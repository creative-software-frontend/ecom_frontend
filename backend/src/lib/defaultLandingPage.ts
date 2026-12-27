import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { DEFAULT_LANDING_PAGE_CONFIG } from "../schemas/landingPage.schema.js";

type LandingPageDbClient = Prisma.TransactionClient | PrismaClient;

export async function createDefaultLandingPageInTx(
  tx: LandingPageDbClient,
  shopId: number,
  _shopName: string,
) {
  return tx.landingPage.create({
    data: {
      shopId,
      productId: null,
      title: "Default Landing Page",
      template: "classic-cod",
      status: "draft",
      isPrimary: false,
      config: DEFAULT_LANDING_PAGE_CONFIG as Prisma.InputJsonValue,
    },
  });
}
