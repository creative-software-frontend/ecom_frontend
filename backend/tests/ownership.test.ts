import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import jwt from "jsonwebtoken";
import sharp from "sharp";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: { findUnique: vi.fn() },
  shop: { findUnique: vi.fn(), findMany: vi.fn() },
  shopOwnership: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    groupBy: vi.fn(),
    updateMany: vi.fn(),
    upsert: vi.fn(),
  },
  order: { groupBy: vi.fn() },
  auditLog: { create: vi.fn() },
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));
vi.mock("../src/lib/ocr.js", () => ({ runOcr: vi.fn() }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");
const { parseEnglishNidText } = await import("../src/lib/nidOcr.js");
const { runOcr } = await import("../src/lib/ocr.js");

const KEY_PROFILE = "11111111-1111-4111-8111-111111111111.webp";
const KEY_FRONT = "22222222-2222-4222-8222-222222222222.webp";
const KEY_BACK = "33333333-3333-4333-8333-333333333333.webp";
const KEY_UNLINKED = "44444444-4444-4444-8444-444444444444.webp";

const cwdSpy = vi.spyOn(process, "cwd");
let tempRoot: string;

beforeAll(async () => {
  tempRoot = await mkdtemp(path.join(tmpdir(), "dzkom-ownership-"));
  cwdSpy.mockReturnValue(tempRoot);
});

afterAll(async () => {
  cwdSpy.mockRestore();
  await rm(tempRoot, { recursive: true, force: true });
});

beforeEach(async () => {
  vi.clearAllMocks();
  prismaMock.auditLog.create.mockResolvedValue({ id: 1 });
  vi.mocked(runOcr).mockResolvedValue("");
  await rm(path.join(tempRoot, "private_uploads"), {
    recursive: true,
    force: true,
  });
});

function authCookie(userId: number): string {
  const token = jwt.sign({ id: userId }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  return `admin_token=${token}`;
}

function makeShopUser(overrides?: {
  id?: number;
  shopId?: number | null;
  roleName?: string;
}) {
  const shopId = overrides?.shopId === undefined ? 7 : overrides.shopId;
  return {
    id: overrides?.id ?? 10,
    email: "owner@shop.com",
    name: "Shop Owner",
    status: "active",
    shopId,
    roleId: 2,
    role: {
      id: 2,
      name: overrides?.roleName ?? "shop_admin",
      displayName: "Shop Admin",
      permissions: { "*": ["*"] },
    },
    shop:
      shopId === null
        ? null
        : {
            id: shopId,
            name: `Shop ${shopId}`,
            slug: `shop-${shopId}`,
            status: "active",
          },
  };
}

function makeSuperAdmin() {
  return {
    id: 1,
    email: "super@example.com",
    name: "Super Admin",
    status: "active",
    shopId: null,
    roleId: 1,
    role: {
      id: 1,
      name: "super_admin",
      displayName: "Super Admin",
      permissions: { "*": ["*"] },
    },
    shop: null,
  };
}

function mockAuthed(
  user: ReturnType<typeof makeShopUser> | ReturnType<typeof makeSuperAdmin>,
) {
  prismaMock.user.findUnique.mockResolvedValue(user);
}

function shopSummary(id: number) {
  return { id, name: `Shop ${id}`, slug: `shop-${id}`, mobile: "01700000000" };
}

type OwnershipOverrides = Partial<{
  shopId: number;
  status: string;
  profilePhotoKey: string | null;
  nidFrontKey: string | null;
  nidBackKey: string | null;
}>;

function makeOwnershipRow(overrides: OwnershipOverrides = {}) {
  const now = new Date("2026-12-01T00:00:00.000Z");
  const shopId = overrides.shopId ?? 7;
  return {
    id: 1,
    shopId,
    status: overrides.status ?? "pending",
    profilePhotoKey: overrides.profilePhotoKey ?? KEY_PROFILE,
    nidFrontKey: overrides.nidFrontKey ?? KEY_FRONT,
    nidBackKey: overrides.nidBackKey ?? KEY_BACK,
    fullName: "MD RASHIDUL ISLAM",
    nidNumber: "12345678901234567",
    dateOfBirth: "1990-05-14",
    fatherOrHusbandName: null,
    motherName: null,
    address: "House 12, Road 4, Mirpur, Dhaka",
    adminNote: null,
    submittedById: 10,
    submittedAt: now,
    reviewedById: null,
    reviewedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

function validSubmitBody() {
  return {
    profilePhotoKey: KEY_PROFILE,
    nidFrontKey: KEY_FRONT,
    nidBackKey: KEY_BACK,
    fullName: "MD RASHIDUL ISLAM",
    nidNumber: "12345678901234567",
    dateOfBirth: "1990-05-14",
    fatherOrHusbandName: "",
    motherName: "",
    address: "House 12, Road 4, Mirpur, Dhaka",
    confirmed: true,
  };
}

async function makePng(): Promise<Buffer> {
  return sharp({
    create: {
      width: 20,
      height: 20,
      channels: 3,
      background: { r: 255, g: 255, b: 255 },
    },
  })
    .png()
    .toBuffer();
}

async function seedDocument(shopId: number, key: string): Promise<Buffer> {
  const directory = path.join(
    tempRoot,
    "private_uploads",
    "ownership",
    String(shopId),
  );
  await mkdir(directory, { recursive: true });
  const buffer = await sharp({
    create: {
      width: 20,
      height: 20,
      channels: 3,
      background: { r: 250, g: 250, b: 250 },
    },
  })
    .webp()
    .toBuffer();
  await writeFile(path.join(directory, key), buffer);
  return buffer;
}

describe("ownership role isolation", () => {
  it("rejects shop staff and super admins on shop ownership endpoints", async () => {
    mockAuthed(makeShopUser({ roleName: "shop_user" }));
    expect(
      (await request(app).get("/api/shop/ownership").set("Cookie", authCookie(10)))
        .status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .post("/api/shop/ownership/submit")
          .set("Cookie", authCookie(10))
          .send(validSubmitBody())
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .post("/api/shop/ownership/extract-nid")
          .set("Cookie", authCookie(10))
          .send({ nidFrontKey: KEY_FRONT })
      ).status,
    ).toBe(403);

    mockAuthed(makeSuperAdmin());
    expect(
      (await request(app).get("/api/shop/ownership").set("Cookie", authCookie(1)))
        .status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/shop/ownership/documents/${KEY_PROFILE}`)
          .set("Cookie", authCookie(1))
      ).status,
    ).toBe(403);
  });

  it("requires authentication and rejects shop users on super admin endpoints", async () => {
    expect((await request(app).get("/api/shop/ownership")).status).toBe(401);
    expect((await request(app).get("/api/admin/super/ownership")).status).toBe(401);

    mockAuthed(makeShopUser());
    expect(
      (
        await request(app)
          .get("/api/admin/super/ownership")
          .set("Cookie", authCookie(10))
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .get("/api/admin/super/ownership/7")
          .set("Cookie", authCookie(10))
      ).status,
    ).toBe(403);
  });
});

describe("private KYC document storage", () => {
  it("stores uploads only under private_uploads and audits them", async () => {
    mockAuthed(makeShopUser());
    prismaMock.shopOwnership.findUnique.mockResolvedValue({ status: "unverified" });

    const res = await request(app)
      .post("/api/shop/ownership/documents")
      .set("Cookie", authCookie(10))
      .attach("image", await makePng(), {
        filename: "nid.png",
        contentType: "image/png",
      });

    expect(res.status).toBe(201);
    expect(res.body.data.key).toMatch(/^[0-9a-f-]{36}\.webp$/);
    expect(res.body.data.url).toBe(
      `/api/shop/ownership/documents/${res.body.data.key}`,
    );
    const stored = await readFile(
      path.join(tempRoot, "private_uploads", "ownership", "7", res.body.data.key),
    );
    expect(stored.length).toBeGreaterThan(0);
    expect(existsSync(path.join(tempRoot, "uploads", "ownership"))).toBe(false);
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "ownership.document_upload" }),
      }),
    );
  });

  it("maps invalid images to 422", async () => {
    mockAuthed(makeShopUser());
    prismaMock.shopOwnership.findUnique.mockResolvedValue({ status: "unverified" });

    const res = await request(app)
      .post("/api/shop/ownership/documents")
      .set("Cookie", authCookie(10))
      .attach("image", Buffer.from("not-an-image"), {
        filename: "bad.png",
        contentType: "image/png",
      });

    expect(res.status).toBe(422);
  });

  it("blocks cross-shop reads and path traversal", async () => {
    await seedDocument(8, KEY_FRONT);
    mockAuthed(makeShopUser());

    const crossShop = await request(app)
      .get(`/api/shop/ownership/documents/${KEY_FRONT}`)
      .set("Cookie", authCookie(10));
    expect(crossShop.status).toBe(404);

    const traversal = await request(app)
      .get("/api/shop/ownership/documents/..%2F8%2F" + KEY_FRONT)
      .set("Cookie", authCookie(10));
    expect(traversal.status).toBe(404);

    const garbage = await request(app)
      .get("/api/shop/ownership/documents/secret.txt")
      .set("Cookie", authCookie(10));
    expect(garbage.status).toBe(404);
  });

  it("serves only keys linked to the requested shop for super admins", async () => {
    const expected = await seedDocument(7, KEY_FRONT);
    mockAuthed(makeSuperAdmin());
    prismaMock.shopOwnership.findUnique.mockResolvedValue({
      ...makeOwnershipRow({ nidFrontKey: KEY_FRONT, nidBackKey: null, profilePhotoKey: null }),
    });

    const ok = await request(app)
      .get(`/api/admin/super/ownership/7/documents/${KEY_FRONT}`)
      .set("Cookie", authCookie(1));
    expect(ok.status).toBe(200);
    expect(ok.headers["content-type"]).toContain("image/webp");
    expect(ok.headers["cache-control"]).toBe("private, no-store");
    expect(ok.headers["x-content-type-options"]).toBe("nosniff");
    expect(ok.body.length).toBe(expected.length);

    const unlinked = await request(app)
      .get(`/api/admin/super/ownership/7/documents/${KEY_UNLINKED}`)
      .set("Cookie", authCookie(1));
    expect(unlinked.status).toBe(404);

    const traversal = await request(app)
      .get("/api/admin/super/ownership/7/documents/..%2F8%2F" + KEY_FRONT)
      .set("Cookie", authCookie(1));
    expect(traversal.status).toBe(404);
  });
});

describe("ownership state lock", () => {
  for (const status of ["pending", "verified"]) {
    it(`blocks uploads, extraction, and resubmission when ${status}`, async () => {
      mockAuthed(makeShopUser());
      prismaMock.shopOwnership.findUnique.mockResolvedValue({ status });

      const upload = await request(app)
        .post("/api/shop/ownership/documents")
        .set("Cookie", authCookie(10))
        .attach("image", await makePng(), {
          filename: "nid.png",
          contentType: "image/png",
        });
      expect(upload.status).toBe(409);

      const extract = await request(app)
        .post("/api/shop/ownership/extract-nid")
        .set("Cookie", authCookie(10))
        .send({ nidFrontKey: KEY_FRONT });
      expect(extract.status).toBe(409);

      const submit = await request(app)
        .post("/api/shop/ownership/submit")
        .set("Cookie", authCookie(10))
        .send(validSubmitBody());
      expect(submit.status).toBe(409);
      expect(prismaMock.shopOwnership.upsert).not.toHaveBeenCalled();
    });
  }

  it("allows resubmission after rejection and clears the review fields", async () => {
    mockAuthed(makeShopUser());
    await seedDocument(7, KEY_PROFILE);
    await seedDocument(7, KEY_FRONT);
    await seedDocument(7, KEY_BACK);
    prismaMock.shopOwnership.findUnique.mockResolvedValue({ status: "rejected" });
    prismaMock.shopOwnership.upsert.mockImplementation(async (args: {
      create: Record<string, unknown>;
    }) => ({ ...makeOwnershipRow(), ...args.create, id: 1 }));

    const res = await request(app)
      .post("/api/shop/ownership/submit")
      .set("Cookie", authCookie(10))
      .send(validSubmitBody());

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("pending");
    const args = prismaMock.shopOwnership.upsert.mock.calls[0]?.[0] as {
      create: Record<string, unknown>;
      update: Record<string, unknown>;
    };
    expect(args.create).toMatchObject({
      status: "pending",
      profilePhotoKey: KEY_PROFILE,
      nidFrontKey: KEY_FRONT,
      nidBackKey: KEY_BACK,
      adminNote: null,
      reviewedById: null,
      reviewedAt: null,
      submittedById: 10,
    });
    expect(args.update).toMatchObject({ status: "pending", adminNote: null });
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "ownership.submit" }),
      }),
    );
  });

  it("returns 422 when a submitted document key has no private file", async () => {
    mockAuthed(makeShopUser());
    prismaMock.shopOwnership.findUnique.mockResolvedValue({ status: "unverified" });

    const res = await request(app)
      .post("/api/shop/ownership/submit")
      .set("Cookie", authCookie(10))
      .send(validSubmitBody());

    expect(res.status).toBe(422);
    expect(prismaMock.shopOwnership.upsert).not.toHaveBeenCalled();
  });
});

describe("English NID OCR", () => {
  it("extracts details from privately stored NID images", async () => {
    mockAuthed(makeShopUser());
    await seedDocument(7, KEY_FRONT);
    await seedDocument(7, KEY_BACK);
    prismaMock.shopOwnership.findUnique.mockResolvedValue({ status: "unverified" });
    vi.mocked(runOcr).mockResolvedValue(
      [
        "Government of the People's Republic of Bangladesh",
        "National ID (NID)",
        "Name: MD RASHIDUL ISLAM",
        "ID NO: 1 2345 6789 01234 567",
        "Date of Birth: 14 May 1990",
      ].join("\n"),
    );

    const res = await request(app)
      .post("/api/shop/ownership/extract-nid")
      .set("Cookie", authCookie(10))
      .send({ nidFrontKey: KEY_FRONT, nidBackKey: KEY_BACK });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      fullName: "MD RASHIDUL ISLAM",
      nidNumber: "12345678901234567",
      dateOfBirth: "1990-05-14",
    });
    expect(runOcr).toHaveBeenCalledTimes(2);
  });

  it("returns 422 when an NID key is missing on disk", async () => {
    mockAuthed(makeShopUser());
    prismaMock.shopOwnership.findUnique.mockResolvedValue({ status: "unverified" });

    const res = await request(app)
      .post("/api/shop/ownership/extract-nid")
      .set("Cookie", authCookie(10))
      .send({ nidFrontKey: KEY_FRONT });

    expect(res.status).toBe(422);
  });
});

describe("super admin review transitions", () => {
  it("approves a pending submission atomically and audits it", async () => {
    mockAuthed(makeSuperAdmin());
    prismaMock.shopOwnership.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.shopOwnership.findUnique.mockResolvedValue({
      ...makeOwnershipRow({ status: "verified" }),
      shop: shopSummary(7),
    });

    const res = await request(app)
      .post("/api/admin/super/ownership/7/approve")
      .set("Cookie", authCookie(1))
      .send({ adminNote: "Verified" });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("verified");
    expect(res.body.data.shop).toMatchObject({ id: 7, name: "Shop 7" });
    expect(prismaMock.shopOwnership.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { shopId: 7, status: "pending" } }),
    );
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "ownership.approve" }),
      }),
    );
  });

  it("returns 409 when the submission is no longer pending and 404 when absent", async () => {
    mockAuthed(makeSuperAdmin());
    prismaMock.shopOwnership.updateMany.mockResolvedValue({ count: 0 });

    prismaMock.shopOwnership.findUnique.mockResolvedValue({ status: "verified" });
    const conflict = await request(app)
      .post("/api/admin/super/ownership/7/approve")
      .set("Cookie", authCookie(1))
      .send({});
    expect(conflict.status).toBe(409);

    prismaMock.shopOwnership.findUnique.mockResolvedValue(null);
    const missing = await request(app)
      .post("/api/admin/super/ownership/7/reject")
      .set("Cookie", authCookie(1))
      .send({ adminNote: "Invalid documents" });
    expect(missing.status).toBe(404);
  });

  it("requires a rejection reason and rejects pending submissions", async () => {
    mockAuthed(makeSuperAdmin());

    const invalid = await request(app)
      .post("/api/admin/super/ownership/7/reject")
      .set("Cookie", authCookie(1))
      .send({ adminNote: "  " });
    expect(invalid.status).toBe(422);
    expect(invalid.body.errors.adminNote).toBe("Rejection reason is required.");

    prismaMock.shopOwnership.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.shopOwnership.findUnique.mockResolvedValue({
      ...makeOwnershipRow({ status: "rejected" }),
      adminNote: "NID does not match",
      shop: shopSummary(7),
    });
    const res = await request(app)
      .post("/api/admin/super/ownership/7/reject")
      .set("Cookie", authCookie(1))
      .send({ adminNote: "NID does not match" });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("rejected");
    expect(res.body.data.adminNote).toBe("NID does not match");
    expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "ownership.reject" }),
      }),
    );
  });

  it("lists non-unverified submissions with filters, counts, and private URLs", async () => {
    mockAuthed(makeSuperAdmin());
    prismaMock.shopOwnership.findMany.mockResolvedValue([
      { ...makeOwnershipRow(), shop: shopSummary(7) },
    ]);
    prismaMock.shopOwnership.groupBy.mockResolvedValue([
      { status: "pending", _count: { _all: 2 } },
      { status: "verified", _count: { _all: 1 } },
    ]);

    const res = await request(app)
      .get("/api/admin/super/ownership?status=pending&q=Rashid")
      .set("Cookie", authCookie(1));

    expect(res.status).toBe(200);
    expect(res.body.data.counts).toEqual({
      total: 3,
      pending: 2,
      verified: 1,
      rejected: 0,
    });
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0].nidFrontKey).toBe(
      `/api/admin/super/ownership/7/documents/${KEY_FRONT}`,
    );
    const args = prismaMock.shopOwnership.findMany.mock.calls[0]?.[0] as {
      where: { status: string; OR: unknown[] };
    };
    expect(args.where.status).toBe("pending");
    expect(args.where.OR).toHaveLength(3);
  });

  it("returns an unverified placeholder for an unsubmitted shop", async () => {
    mockAuthed(makeSuperAdmin());
    prismaMock.shop.findUnique.mockResolvedValue(shopSummary(7));
    prismaMock.shopOwnership.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .get("/api/admin/super/ownership/7")
      .set("Cookie", authCookie(1));

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      shopId: 7,
      status: "unverified",
      fullName: null,
      nidFrontKey: null,
      shop: { id: 7 },
    });
  });
});

describe("super admin shops list", () => {
  it("exposes ownershipStatus on shop list items", async () => {
    mockAuthed(makeSuperAdmin());
    prismaMock.order.groupBy.mockResolvedValue([]);
    prismaMock.shop.findMany.mockResolvedValue([
      {
        id: 7,
        name: "Shop 7",
        slug: "shop-7",
        status: "active",
        division: "Dhaka",
        ownerName: null,
        mobile: null,
        address: null,
        trialEndsAt: null,
        expiryDate: null,
        accountBalance: 0,
        smsBalance: 0,
        orderFee: 2,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
        _count: { users: 1 },
        ownership: { status: "pending" },
      },
    ]);

    const res = await request(app)
      .get("/api/admin/super/shops")
      .set("Cookie", authCookie(1));

    expect(res.status).toBe(200);
    expect(res.body.data[0].ownershipStatus).toBe("pending");
    expect(prismaMock.shop.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          ownership: { select: { status: true } },
        }),
      }),
    );
  });
});

describe("parseEnglishNidText", () => {
  it("extracts 10, 13, and 17 digit NIDs and ignores Bengali noise", () => {
    expect(
      parseEnglishNidText([
        "বাংলাদেশ সরকার জাতীয় পরিচয়পত্র",
        "ID NO: 1234567890",
        "ID No: 12 3456 7890 123",
        "ID NO: 1 2345 6789 01234 567",
      ]).nidNumber,
    ).toBe("12345678901234567");
    expect(parseEnglishNidText(["ID NO: 12 3456 7890 123"]).nidNumber).toBe(
      "1234567890123",
    );
    expect(parseEnglishNidText(["ID NO: 1234567890"]).nidNumber).toBe(
      "1234567890",
    );
  });

  it("normalizes English DOB formats and validates calendar dates", () => {
    expect(
      parseEnglishNidText(["Date of Birth: 14 May 1990"]).dateOfBirth,
    ).toBe("1990-05-14");
    expect(
      parseEnglishNidText(["Date of Birth: 14/05/1990"]).dateOfBirth,
    ).toBe("1990-05-14");
    expect(parseEnglishNidText(["DOB: 14-05-1990"]).dateOfBirth).toBe(
      "1990-05-14",
    );
    expect(parseEnglishNidText(["1990-05-14"]).dateOfBirth).toBe("1990-05-14");
    expect(
      parseEnglishNidText(["Date of Birth: 31/02/1990"]).dateOfBirth,
    ).toBeUndefined();
    expect(parseEnglishNidText(["Date of Birth: 14 May 2099"]).dateOfBirth).toBeUndefined();
  });

  it("reads an English Name line and skips boilerplate", () => {
    const parsed = parseEnglishNidText([
      "Government of the People's Republic of Bangladesh",
      "National ID (NID)",
      "Date of Birth: 14 May 1990",
      "Name: MD RASHIDUL ISLAM",
    ]);
    expect(parsed.fullName).toBe("MD RASHIDUL ISLAM");
    expect(
      parseEnglishNidText(["Name: Government of Bangladesh"]).fullName,
    ).toBeUndefined();
    expect(
      parseEnglishNidText(["নাম: মোহাম্মদ রাশিদুল"]).fullName,
    ).toBeUndefined();
  });
});
