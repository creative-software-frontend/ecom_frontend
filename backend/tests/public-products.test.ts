import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = {
  product: { findMany: vi.fn(), findFirst: vi.fn() },
};

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));

const { app } = await import("../src/app.js");

const publicProduct = {
  id: 5,
  slug: "ultrahot",
  name: "Ultrahot",
  buyingPrice: 100,
  enableStockAlert: true,
  stockAlertQty: 5,
  isBlocked: false,
  isActive: true,
  isPublic: true,
  shopId: 1,
  salesCount: 99,
  reviews: [
    {
      id: 1,
      name: "Customer",
      location: "Dhaka",
      rating: 5,
      comment: "Great",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      status: "approved",
      email: "private@example.com",
      phone: "01700000000",
      ipAddress: "127.0.0.1",
    },
    {
      id: 2,
      name: "Pending",
      location: null,
      rating: 1,
      comment: "Hidden",
      createdAt: new Date("2026-01-02T00:00:00.000Z"),
      status: "pending",
      email: "hidden@example.com",
      phone: "01700000001",
      ipAddress: "127.0.0.2",
    },
  ],
};

describe("Public product projections and visibility", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const { reviews, ...safeProduct } = publicProduct;
    prismaMock.product.findMany.mockResolvedValue([publicProduct]);
    prismaMock.product.findFirst.mockResolvedValue({
      ...safeProduct,
      reviews: [
        {
          id: reviews[0].id,
          name: reviews[0].name,
          location: reviews[0].location,
          rating: reviews[0].rating,
          comment: reviews[0].comment,
          createdAt: reviews[0].createdAt,
        },
      ],
    });
  });

  it("rejects list requests without a shop scope", async () => {
    const res = await request(app).get("/api/products");

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(prismaMock.product.findMany).not.toHaveBeenCalled();
  });

  it("rejects invalid shopId on list and detail endpoints", async () => {
    const list = await request(app).get("/api/products?shopId=abc");
    const detail = await request(app).get("/api/products/ultrahot?shopId=abc");

    expect(list.status).toBe(400);
    expect(detail.status).toBe(400);
    expect(prismaMock.product.findMany).not.toHaveBeenCalled();
    expect(prismaMock.product.findFirst).not.toHaveBeenCalled();
  });

  it("enforces visibility, active-shop filters and strict select on list", async () => {
    const res = await request(app).get("/api/products?shopId=1");

    expect(res.status).toBe(200);
    expect(prismaMock.product.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          isPublic: true,
          isActive: true,
          isBlocked: false,
          shop: { status: "active" },
          shopId: 1,
        },
        select: expect.objectContaining({
          id: true,
          shop: { select: { id: true, name: true, slug: true } },
          variants: expect.any(Object),
        }),
      }),
    );
    const select = prismaMock.product.findMany.mock.calls[0][0].select;
    for (const field of [
      "buyingPrice",
      "enableStockAlert",
      "stockAlertQty",
      "isBlocked",
      "isActive",
      "isPublic",
      "shopId",
      "salesCount",
    ]) {
      expect(select).not.toHaveProperty(field);
    }
  });

  it("excludes suspended shops even when an explicit shopId is supplied", async () => {
    const res = await request(app).get("/api/products?shopId=1");

    expect(res.status).toBe(200);
    expect(prismaMock.product.findMany.mock.calls[0][0].where).toMatchObject({
      shop: { status: "active" },
    });
  });

  it("excludes suspended shops even when an explicit shop slug is supplied", async () => {
    const res = await request(app).get("/api/products?shop=shop-1");

    expect(res.status).toBe(200);
    expect(prismaMock.product.findMany.mock.calls[0][0].where).toMatchObject({
      shop: { status: "active", slug: "shop-1" },
    });
  });

  it("filters detail reviews to approved only and omits private fields", async () => {
    const res = await request(app).get("/api/products/ultrahot?shopId=1");

    expect(res.status).toBe(200);
    expect(prismaMock.product.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          isPublic: true,
          isActive: true,
          isBlocked: false,
          shop: { status: "active" },
        }),
        select: expect.objectContaining({
          reviews: expect.objectContaining({
            where: { status: "approved" },
            select: {
              id: true,
              name: true,
              location: true,
              rating: true,
              comment: true,
              createdAt: true,
            },
          }),
        }),
      }),
    );

    const detailSelect = prismaMock.product.findFirst.mock.calls[0][0].select;
    for (const field of [
      "buyingPrice",
      "enableStockAlert",
      "stockAlertQty",
      "isBlocked",
      "isActive",
      "isPublic",
      "shopId",
      "salesCount",
    ]) {
      expect(detailSelect).not.toHaveProperty(field);
    }
    expect(res.body.data.reviews).toHaveLength(1);
    expect(res.body.data.reviews[0]).toEqual({
      id: 1,
      name: "Customer",
      location: "Dhaka",
      rating: 5,
      comment: "Great",
      createdAt: "2026-01-01T00:00:00.000Z",
    });
    for (const field of [
      "status",
      "email",
      "phone",
      "ipAddress",
      "productId",
    ]) {
      expect(detailSelect.reviews.select).not.toHaveProperty(field);
    }
  });
});
