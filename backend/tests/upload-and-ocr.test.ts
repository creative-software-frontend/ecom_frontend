import { unlink } from "node:fs/promises";
import path from "node:path";
import jwt from "jsonwebtoken";
import sharp from "sharp";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  user: { findUnique: vi.fn() },
  auditLog: { create: vi.fn().mockResolvedValue({ id: 1 }) },
};

const runOcrMock = vi.fn();

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));
vi.mock("../src/lib/ocr.js", () => ({ runOcr: runOcrMock }));

const { app } = await import("../src/app.js");
const { JWT_SECRET } = await import("../src/config/env.js");

function authCookie(userId: number): string {
  const token = jwt.sign({ id: userId }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  return `admin_token=${token}`;
}

function makeUser(overrides: {
  id?: number;
  shopId?: number | null;
  roleName?: string;
  permissions?: Record<string, string[]>;
}) {
  const shopId = overrides.shopId === undefined ? 42 : overrides.shopId;
  return {
    id: overrides.id ?? 10,
    email: "user@shop42.com",
    name: "Shop User",
    status: "active",
    shopId,
    roleId: 3,
    role: {
      id: 3,
      name: overrides.roleName ?? "shop_admin",
      displayName: "Shop Admin",
      permissions: overrides.permissions ?? {
        products: ["read", "create", "update"],
        settings: ["read", "update"],
      },
    },
    shop:
      shopId === null
        ? null
        : { id: shopId, name: "Shop 42", slug: "shop-42", status: "active" },
  };
}

async function makeValidPng(): Promise<Buffer> {
  return sharp({
    create: {
      width: 24,
      height: 24,
      channels: 3,
      background: { r: 255, g: 255, b: 255 },
    },
  })
    .png()
    .toBuffer();
}

describe("POST /api/uploads & POST /api/shop/recharge/extract", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.user.findUnique.mockResolvedValue(makeUser({}));
  });

  it("rejects unauthenticated uploads with 401 and missing folder permissions with 403", async () => {
    const unauth = await request(app).post("/api/uploads");
    expect(unauth.status).toBe(401);

    prismaMock.user.findUnique.mockResolvedValue(
      makeUser({ roleName: "salesman", permissions: { orders: ["read"] } }),
    );
    const png = await makeValidPng();

    const prodDenied = await request(app)
      .post("/api/uploads?folder=products")
      .set("Cookie", authCookie(10))
      .attach("image", png, "test.png");
    expect(prodDenied.status).toBe(403);

    const expDenied = await request(app)
      .post("/api/uploads?folder=expenses")
      .set("Cookie", authCookie(10))
      .attach("image", png, "test.png");
    expect(expDenied.status).toBe(403);
  });

  it("returns clean JSON 422/413 for invalid upload folders, MIME types, oversized files, and corrupt images", async () => {
    const png = await makeValidPng();

    const badFolder = await request(app)
      .post("/api/uploads?folder=../etc")
      .set("Cookie", authCookie(10))
      .attach("image", png, "test.png");
    expect(badFolder.status).toBe(422);
    expect(badFolder.body.message).toBe("Invalid upload folder.");

    const badMime = await request(app)
      .post("/api/uploads?folder=products")
      .set("Cookie", authCookie(10))
      .attach("image", Buffer.from("not-an-image"), {
        filename: "test.txt",
        contentType: "text/plain",
      });
    expect(badMime.status).toBe(422);

    const tooLarge = await request(app)
      .post("/api/uploads?folder=products")
      .set("Cookie", authCookie(10))
      .attach("image", Buffer.alloc(5 * 1024 * 1024 + 10, 1), {
        filename: "big.png",
        contentType: "image/png",
      });
    expect(tooLarge.status).toBe(413);

    const corrupt = await request(app)
      .post("/api/uploads?folder=products")
      .set("Cookie", authCookie(10))
      .attach("image", Buffer.from("corrupted-png-bytes"), {
        filename: "bad.png",
        contentType: "image/png",
      });
    expect(corrupt.status).toBe(422);
    expect(corrupt.body.message).toBe("Invalid or corrupted image file.");
  });

  it("converts valid uploads to .webp and returns 201", async () => {
    const png = await makeValidPng();
    const res = await request(app)
      .post("/api/uploads?folder=products")
      .set("Cookie", authCookie(10))
      .attach("image", png, "valid.png");

    expect(res.status).toBe(201);
    expect(res.body.data.url).toMatch(
      /^\/uploads\/products\/[0-9a-f-]+\.webp$/,
    );

    const savedPath = path.resolve(
      process.cwd(),
      String(res.body.data.url).replace(/^\//, ""),
    );
    await unlink(savedPath);
  });

  it("enforces settings:update RBAC and shop scope on POST /api/shop/recharge/extract", async () => {
    const png = await makeValidPng();

    prismaMock.user.findUnique.mockResolvedValue(
      makeUser({ roleName: "salesman", permissions: { orders: ["read"] } }),
    );
    const staffDenied = await request(app)
      .post("/api/shop/recharge/extract")
      .set("Cookie", authCookie(10))
      .attach("screenshot", png, "receipt.png");
    expect(staffDenied.status).toBe(403);
    expect(runOcrMock).not.toHaveBeenCalled();

    prismaMock.user.findUnique.mockResolvedValue(
      makeUser({
        id: 1,
        shopId: null,
        roleName: "super_admin",
        permissions: { "*": ["*"] },
      }),
    );
    const superDenied = await request(app)
      .post("/api/shop/recharge/extract")
      .set("Cookie", authCookie(1))
      .attach("screenshot", png, "receipt.png");
    expect(superDenied.status).toBe(403);
    expect(runOcrMock).not.toHaveBeenCalled();
  });

  it("returns clean JSON 413/422 on invalid recharge screenshots and 200 on valid OCR", async () => {
    const badMime = await request(app)
      .post("/api/shop/recharge/extract")
      .set("Cookie", authCookie(10))
      .attach("screenshot", Buffer.from("plain-text"), {
        filename: "note.txt",
        contentType: "text/plain",
      });
    expect(badMime.status).toBe(422);

    const tooLarge = await request(app)
      .post("/api/shop/recharge/extract")
      .set("Cookie", authCookie(10))
      .attach("screenshot", Buffer.alloc(5 * 1024 * 1024 + 10, 1), {
        filename: "huge.png",
        contentType: "image/png",
      });
    expect(tooLarge.status).toBe(413);

    const corrupt = await request(app)
      .post("/api/shop/recharge/extract")
      .set("Cookie", authCookie(10))
      .attach("screenshot", Buffer.from("fake-png-bytes"), {
        filename: "corrupt.png",
        contentType: "image/png",
      });
    expect(corrupt.status).toBe(422);
    expect(runOcrMock).not.toHaveBeenCalled();

    runOcrMock.mockResolvedValueOnce(
      "bKash Payment Successful\nTrxID: 9J4K8LMNPQ\nAmount: BDT 1500\nFrom: 01712345678",
    );
    const png = await makeValidPng();
    const ok = await request(app)
      .post("/api/shop/recharge/extract")
      .set("Cookie", authCookie(10))
      .attach("screenshot", png, "receipt.png");

    expect(ok.status).toBe(200);
    expect(ok.body.data).toMatchObject({
      trxId: "9J4K8LMNPQ",
      amount: 1500,
      account: "01712345678",
    });
  });
});
