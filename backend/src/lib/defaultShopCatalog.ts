import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";

type DbClient = Prisma.TransactionClient | PrismaClient;

const DEFAULT_SECTIONS = [
  { name: "Flash Sale", slug: "flash-sale" },
  { name: "New Arrivals", slug: "new-arrivals" },
  { name: "Featured Products", slug: "featured-products" },
  { name: "Upcoming Products", slug: "upcoming-products" },
] as const;

const DEFAULT_SIZE_OPTIONS = [
  { name: "S", slug: "s" },
  { name: "M", slug: "m" },
  { name: "L", slug: "l" },
  { name: "XL", slug: "xl" },
] as const;

const DEFAULT_COLOR_OPTIONS = [
  { name: "Red", slug: "red" },
  { name: "Green", slug: "green" },
  { name: "Blue", slug: "blue" },
  { name: "Black", slug: "black" },
] as const;

const DEFAULT_EXPENSE_HEADS = [
  { title: "Rent", description: "Shop rent and related facility charges." },
  { title: "Utilities", description: "Electricity, internet, and utility bills." },
  { title: "Marketing", description: "Ad spend and promotional campaign costs." },
] as const;

export async function seedDefaultShopCatalogInTx(tx: DbClient, shopId: number) {
  await tx.productSection.createMany({
    data: DEFAULT_SECTIONS.map((section) => ({
      shopId,
      name: section.name,
      slug: section.slug,
      isActive: true,
    })),
    skipDuplicates: true,
  });

  await tx.variantOption.createMany({
    data: [
      ...DEFAULT_SIZE_OPTIONS.map((option) => ({
        shopId,
        attribute: "size" as const,
        name: option.name,
        slug: option.slug,
        isActive: true,
      })),
      ...DEFAULT_COLOR_OPTIONS.map((option) => ({
        shopId,
        attribute: "color" as const,
        name: option.name,
        slug: option.slug,
        isActive: true,
      })),
    ],
    skipDuplicates: true,
  });

  await tx.expenseHead.createMany({
    data: DEFAULT_EXPENSE_HEADS.map((head) => ({
      shopId,
      title: head.title,
      description: head.description,
    })),
    skipDuplicates: true,
  });
}
