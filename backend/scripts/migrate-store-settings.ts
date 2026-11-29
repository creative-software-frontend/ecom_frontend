import "dotenv/config";
import { readFile } from "node:fs/promises";
import { prisma } from "../src/lib/prisma.js";

// Legacy store.json shape (what readJsonFile returned previously).
type LegacyStoreSettings = {
  name?: string;
  url?: string;
  tagline?: string;
  currency?: string;
  currency_symbol?: string;
  language?: string;
  contact?: { phone?: string; whatsapp?: string };
  delivery?: {
    method?: string;
    note?: string;
    free_delivery?: boolean;
    delivery_charge?: number;
  };
};

// Location is the same as db.service.ts used previously.
const STORE_JSON_PATH = new URL("../src/data/store.json", import.meta.url);

async function loadLegacy(): Promise<LegacyStoreSettings> {
  try {
    const raw = await readFile(STORE_JSON_PATH, "utf-8");
    return JSON.parse(raw) as LegacyStoreSettings;
  } catch {
    // File missing -> return empty, we'll fall back to defaults.
    return {};
  }
}

async function resolveDefaultShop() {
  // Prefer the legacy shop, then fall back to the first shop available.
  const named = await prisma.shop.findFirst({
    where: {
      OR: [{ slug: "power-zenox" }, { name: "Power Zenox" }],
    },
    orderBy: { id: "asc" },
  });
  if (named) return named;
  return prisma.shop.findFirst({ orderBy: { id: "asc" } });
}

async function main() {
  const legacy = await loadLegacy();

  const shop = await resolveDefaultShop();
  if (!shop) {
    throw new Error("No shop found. Create a shop before seeding settings.");
  }

  const name = legacy.name ?? "Power Zenox";
  const tagline =
    legacy.tagline ?? "Natural Herbal Health & Wellness Solutions";
  const phone = legacy.contact?.phone ?? "01712345678";
  const whatsapp = legacy.contact?.whatsapp ?? phone;

  // Upsert per shop — repeat runs are safe (idempotent).
  const row = await prisma.storeSettings.upsert({
    where: { shopId: shop.id },
    update: {},
    create: {
      shopId: shop.id,
      name,
      tagline,
      description: "",
      logo: null,
      phone,
      phone2: null,
      whatsapp,
      whatsapp2: null,
      email: "support@powerzenox.com",
      address: "Dhaka, Bangladesh",
      googleMapsUrl: null,
      facebook: null,
      instagram: null,
      youtube: null,
      tiktok: null,
    },
  });

  console.log("✅ StoreSettings seeded:", {
    shopId: shop.id,
    id: row.id,
    name: row.name,
    phone: row.phone,
  });

  // Seed empty settings for the default shop; marketing stays a platform singleton.
  await Promise.all([
    prisma.storefrontSettings.upsert({
      where: { shopId: shop.id },
      update: {},
      create: { shopId: shop.id },
    }),
    prisma.orderSettings.upsert({
      where: { shopId: shop.id },
      update: {},
      create: { shopId: shop.id },
    }),
    prisma.marketingSettings.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1 },
    }),
  ]);
  console.log(
    `✅ Empty settings seeded for shop ${shop.id} (storefront, order) and platform marketing singleton`,
  );
}

main()
  .catch((e) => {
    console.error("❌ Migration failed:", e);

    const globalWithProcess = globalThis as typeof globalThis & {
      process?: { exit?: (code?: number) => void };
    };

    if (globalWithProcess.process?.exit) {
      globalWithProcess.process.exit(1);
    }
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
