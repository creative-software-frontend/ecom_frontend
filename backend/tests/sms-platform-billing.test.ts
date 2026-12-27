import { describe, expect, it, vi, beforeEach } from "vitest";
import { Prisma } from "../generated/prisma/client.js";

const prismaMock = {
  shop: {
    updateMany: vi.fn(),
    update: vi.fn(),
    findUnique: vi.fn(),
  },
  smsGatewayAccount: {
    findUnique: vi.fn(),
  },
  platformSmsConfig: {
    findUnique: vi.fn(),
  },
  smsLog: {
    create: vi.fn(),
  },
};

const sendTestSmsMock = vi.fn();

vi.mock("../src/lib/prisma.js", () => ({ prisma: prismaMock }));
vi.mock("../src/lib/smsGatewayTester.js", () => ({
  sendTestSms: sendTestSmsMock,
}));

const { calculateSmsParts, computeSmsCost } = await import("../src/lib/smsParts.js");
const { sendShopSms } = await import("../src/lib/smsDispatch.js");

describe("smsParts", () => {
  it("calculates GSM-7 single and multipart parts with extended chars", () => {
    expect(calculateSmsParts("Hello")).toEqual({ encoding: "gsm7", length: 5, parts: 1 });
    expect(calculateSmsParts("€")).toEqual({ encoding: "gsm7", length: 2, parts: 1 }); // extended
    expect(calculateSmsParts("a".repeat(160))).toEqual({ encoding: "gsm7", length: 160, parts: 1 });
    expect(calculateSmsParts("a".repeat(161))).toEqual({ encoding: "gsm7", length: 161, parts: 2 });
    expect(calculateSmsParts("a".repeat(153 * 2))).toEqual({ encoding: "gsm7", length: 306, parts: 2 });
    expect(calculateSmsParts("a".repeat(153 * 2 + 1))).toEqual({ encoding: "gsm7", length: 307, parts: 3 });
  });

  it("calculates Unicode/Bangla parts", () => {
    expect(calculateSmsParts("বাংলা")).toEqual({ encoding: "unicode", length: 5, parts: 1 });
    expect(calculateSmsParts("অ".repeat(70))).toEqual({ encoding: "unicode", length: 70, parts: 1 });
    expect(calculateSmsParts("অ".repeat(71))).toEqual({ encoding: "unicode", length: 71, parts: 2 });
    expect(calculateSmsParts("অ".repeat(67 * 2 + 1))).toEqual({ encoding: "unicode", length: 135, parts: 3 });
  });

  it("computes decimal cost", () => {
    expect(computeSmsCost(2, "0.50").toString()).toBe("1");
    expect(computeSmsCost(3, new Prisma.Decimal("0.35")).toFixed(2)).toBe("1.05");
  });
});

describe("sendShopSms platform billing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.smsLog.create.mockResolvedValue({ id: 1 });
  });

  it("uses own gateway without deducting balance", async () => {
    prismaMock.smsGatewayAccount.findUnique.mockResolvedValue({
      enabled: true,
      endpointUrl: "https://sms.example.com",
      apiKey: "enc",
      secretKey: null,
      senderId: "S",
      authHeader: "bearer",
      requestConfig: null,
      smsMode: "own_gateway",
    });
    sendTestSmsMock.mockResolvedValue({ ok: true, message: "Sent" });

    const result = await sendShopSms({
      shopId: 7,
      mobile: "01712345678",
      message: "Hello",
      orderId: 1,
      event: "confirmed",
      title: "Confirmed",
    });

    expect(result).toMatchObject({ ok: true, providerMode: "own_gateway", cost: new Prisma.Decimal(0) });
    expect(prismaMock.shop.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.smsLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ providerMode: "own_gateway", cost: new Prisma.Decimal(0) }),
    }));
  });

  it("rejects platform mode when insufficient balance (no send, no deduction)", async () => {
    prismaMock.smsGatewayAccount.findUnique.mockResolvedValue({
      enabled: true, endpointUrl: "https://own", apiKey: "k", secretKey: null,
      senderId: null, authHeader: "bearer", requestConfig: null, smsMode: "platform_sms",
    });
    prismaMock.platformSmsConfig.findUnique.mockResolvedValue({
      enabled: true, endpointUrl: "https://platform", apiKey: "pk", secretKey: null,
      senderId: "P", authHeader: "bearer", requestConfig: null,
      shopSmsEnabled: true, smsRatePerPart: new Prisma.Decimal("0.50"),
    });
    prismaMock.shop.updateMany.mockResolvedValue({ count: 0 });

    const result = await sendShopSms({
      shopId: 7, mobile: "01712345678", message: "Hello", orderId: null, event: "campaign", title: "T",
    });

    expect(result.ok).toBe(false);
    expect(result.message).toContain("Insufficient SMS balance");
    expect(sendTestSmsMock).not.toHaveBeenCalled();
    expect(prismaMock.smsLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: "failed", cost: new Prisma.Decimal(0), providerMode: "platform_sms" }),
    }));
  });

  it("deducts before send, keeps deduction on success", async () => {
    prismaMock.smsGatewayAccount.findUnique.mockResolvedValue({
      enabled: false, endpointUrl: null, apiKey: null, secretKey: null,
      senderId: null, authHeader: "bearer", requestConfig: null, smsMode: "platform_sms",
    });
    prismaMock.platformSmsConfig.findUnique.mockResolvedValue({
      enabled: true, endpointUrl: "https://platform", apiKey: "pk", secretKey: null,
      senderId: "P", authHeader: "bearer", requestConfig: null,
      shopSmsEnabled: true, smsRatePerPart: new Prisma.Decimal("0.50"),
    });
    prismaMock.shop.updateMany.mockResolvedValue({ count: 1 });
    sendTestSmsMock.mockResolvedValue({ ok: true, message: "OK" });

    const result = await sendShopSms({
      shopId: 7, mobile: "01712345678", message: "বাংলা", orderId: 2, event: "pending", title: "Pending",
    });

    expect(prismaMock.shop.updateMany).toHaveBeenCalledTimes(1);
    const reserveArgs = prismaMock.shop.updateMany.mock.calls[0]?.[0] as { where: { smsBalance: { gte: Prisma.Decimal } }; data: { smsBalance: { decrement: Prisma.Decimal } } };
    expect(reserveArgs.data.smsBalance.decrement.toFixed(2)).toBe("0.50");
    expect(result).toMatchObject({ ok: true, providerMode: "platform_sms", smsParts: 1 });
    expect(result.cost.toFixed(2)).toBe("0.50");
    expect(prismaMock.shop.update).not.toHaveBeenCalled(); // no refund
  });

  it("refunds once on provider failure and logs failed cost 0", async () => {
    prismaMock.smsGatewayAccount.findUnique.mockResolvedValue({
      enabled: false, endpointUrl: null, apiKey: null, secretKey: null,
      senderId: null, authHeader: "bearer", requestConfig: null, smsMode: "platform_sms",
    });
    prismaMock.platformSmsConfig.findUnique.mockResolvedValue({
      enabled: true, endpointUrl: "https://platform", apiKey: "pk", secretKey: null,
      senderId: "P", authHeader: "bearer", requestConfig: null,
      shopSmsEnabled: true, smsRatePerPart: new Prisma.Decimal("0.50"),
    });
    prismaMock.shop.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.shop.update.mockResolvedValue({ id: 7 });
    sendTestSmsMock.mockResolvedValue({ ok: false, message: "Provider down" });

    const result = await sendShopSms({
      shopId: 7, mobile: "01712345678", message: "Hello", orderId: null, event: "campaign", title: "T",
    });

    expect(result.ok).toBe(false);
    expect(result.cost.toFixed(2)).toBe("0.00");
    expect(prismaMock.shop.update).toHaveBeenCalledTimes(1);
    const refundArgs = prismaMock.shop.update.mock.calls[0]?.[0] as { data: { smsBalance: { increment: Prisma.Decimal } } };
    expect(refundArgs.data.smsBalance.increment.toFixed(2)).toBe("0.50");
    expect(prismaMock.smsLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: "failed", cost: new Prisma.Decimal(0) }),
    }));
  });
});
