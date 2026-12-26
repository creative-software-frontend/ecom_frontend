import type { Role, Shop, User } from "../../generated/prisma/client.js";

declare global {
  namespace Express {
    interface Request {
      user?: User & { role: Role; shop: Shop | null };
      permissions?: Record<string, string[]>;
      /** Set by requireShopApiKey for `/s/:shopSlug/api/*` requests. */
      externalShop?: {
        id: number;
        name: string;
        slug: string;
        mobile: string | null;
        address: string | null;
      };
    }
  }
}

export {};
