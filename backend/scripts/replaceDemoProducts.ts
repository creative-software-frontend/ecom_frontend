import "dotenv/config";
import { mkdirSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { Prisma, type Product } from "../generated/prisma/client.js";
import { prisma } from "../src/lib/prisma.js";
import { formatShopOrderNumber } from "../src/lib/orderNumber.js";
import productsJson from "../src/data/products.json" with { type: "json" };
import ordersJson from "../src/data/orders.json" with { type: "json" };

type ProductSeed = {
  slug: string;
  name: string;
  brand_name: string;
  category: string;
  price: { current: number; regular: number; discount_percent: number };
  badge?: string;
  short_description: string;
  description: string;
  specs: Array<{ label: string }>;
  images: string[];
  in_stock: boolean;
  isActive: boolean;
  stock_quantity: number;
  order_form?: Prisma.InputJsonValue;
};

type OrderSeed = {
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  notes?: string | null;
  deliveryArea: string;
  deliveryCharge: number;
  subtotal: number;
  total: number;
  paymentMethod: string;
  paymentStatus: string;
  status: string;
  createdAt: string;
  items: Array<{ productSlug: string; quantity: number; unitPrice: number }>;
};

type ImageSpec = {
  fileName: string;
  title: string;
  subtitle: string;
  accent: string;
  accentSoft: string;
  bgTop: string;
  bgBottom: string;
  icon: string;
};

const IMAGE_SPECS: ImageSpec[] = [
  {
    fileName: "demo-smartwatch.webp",
    title: "Nova Smart Watch",
    subtitle: "AMOLED | Bluetooth Calling | 7-Day Battery",
    accent: "#0F766E",
    accentSoft: "#CCFBF1",
    bgTop: "#F0FDFA",
    bgBottom: "#D9F3EF",
    icon: "watch",
  },
  {
    fileName: "demo-earbuds.webp",
    title: "Pulse Wireless Earbuds",
    subtitle: "ANC | 30H Playtime | Bluetooth 5.3",
    accent: "#1D4ED8",
    accentSoft: "#DBEAFE",
    bgTop: "#EFF6FF",
    bgBottom: "#DBEAFE",
    icon: "earbuds",
  },
  {
    fileName: "demo-panjabi.webp",
    title: "Heritage Cotton Panjabi",
    subtitle: "Premium Cotton | Tailored Fit | Eid Ready",
    accent: "#92400E",
    accentSoft: "#FEF3C7",
    bgTop: "#FFFBEB",
    bgBottom: "#FDE68A",
    icon: "panjabi",
  },
  {
    fileName: "demo-wallet.webp",
    title: "Urban Leather Wallet",
    subtitle: "Full-Grain Leather | 8 Card Slots | Slim",
    accent: "#7C2D12",
    accentSoft: "#FED7AA",
    bgTop: "#FFF7ED",
    bgBottom: "#FED7AA",
    icon: "wallet",
  },
  {
    fileName: "demo-polo.webp",
    title: "Classic Pique Polo",
    subtitle: "Soft Cotton | Breathable | Everyday Comfort",
    accent: "#166534",
    accentSoft: "#DCFCE7",
    bgTop: "#F0FDF4",
    bgBottom: "#DCFCE7",
    icon: "polo",
  },
  {
    fileName: "demo-flask.webp",
    title: "Aqua Insulated Flask",
    subtitle: "500ml | Hot & Cold 12H | Stainless Steel",
    accent: "#0369A1",
    accentSoft: "#E0F2FE",
    bgTop: "#F0F9FF",
    bgBottom: "#BAE6FD",
    icon: "flask",
  },
];

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function iconMarkup(icon: ImageSpec["icon"], accent: string): string {
  switch (icon) {
    case "watch":
      return `
        <rect x="340" y="190" width="120" height="80" rx="28" fill="${accent}" opacity="0.18"/>
        <rect x="340" y="530" width="120" height="80" rx="28" fill="${accent}" opacity="0.18"/>
        <circle cx="400" cy="400" r="150" fill="#FFFFFF" stroke="${accent}" stroke-width="18"/>
        <circle cx="400" cy="400" r="118" fill="${accent}" opacity="0.08" stroke="${accent}" stroke-width="6"/>
        <line x1="400" y1="400" x2="400" y2="320" stroke="${accent}" stroke-width="10" stroke-linecap="round"/>
        <line x1="400" y1="400" x2="465" y2="430" stroke="${accent}" stroke-width="8" stroke-linecap="round"/>
        <circle cx="400" cy="400" r="10" fill="${accent}"/>
        <circle cx="560" cy="285" r="16" fill="${accent}"/>
      `;
    case "earbuds":
      return `
        <path d="M290 290 C290 220 340 190 390 210 C430 226 445 270 445 330 L445 470 C445 520 420 545 385 545 C340 545 315 505 315 460 L315 360 C315 330 300 315 290 310 Z" fill="#FFFFFF" stroke="${accent}" stroke-width="12"/>
        <path d="M510 290 C510 220 460 190 410 210 C370 226 355 270 355 330 L355 470 C355 520 380 545 415 545 C460 545 485 505 485 460 L485 360 C485 330 500 315 510 310 Z" fill="#FFFFFF" stroke="${accent}" stroke-width="12"/>
        <rect x="255" y="300" width="50" height="95" rx="18" fill="${accent}" opacity="0.18" stroke="${accent}" stroke-width="6"/>
        <rect x="495" y="300" width="50" height="95" rx="18" fill="${accent}" opacity="0.18" stroke="${accent}" stroke-width="6"/>
        <path d="M350 560 C370 600 430 600 450 560" fill="none" stroke="${accent}" stroke-width="8" stroke-linecap="round"/>
      `;
    case "panjabi":
      return `
        <path d="M400 210 L320 260 L250 340 L300 380 L330 350 L330 590 L470 590 L470 350 L500 380 L550 340 L480 260 Z" fill="#FFFFFF" stroke="${accent}" stroke-width="12" stroke-linejoin="round"/>
        <path d="M400 210 L360 290 L400 340 L440 290 Z" fill="${accent}" opacity="0.10" stroke="${accent}" stroke-width="8"/>
        <line x1="400" y1="340" x2="400" y2="560" stroke="${accent}" stroke-width="6"/>
        <circle cx="400" cy="390" r="6" fill="${accent}"/>
        <circle cx="400" cy="430" r="6" fill="${accent}"/>
        <circle cx="400" cy="470" r="6" fill="${accent}"/>
        <path d="M330 430 L470 430" stroke="${accent}" stroke-width="4" opacity="0.25"/>
      `;
    case "wallet":
      return `
        <rect x="220" y="300" width="360" height="220" rx="28" fill="#FFFFFF" stroke="${accent}" stroke-width="12"/>
        <rect x="220" y="300" width="360" height="70" rx="28" fill="${accent}" opacity="0.10"/>
        <line x1="220" y1="370" x2="580" y2="370" stroke="${accent}" stroke-width="6"/>
        <rect x="470" y="395" width="80" height="55" rx="12" fill="${accent}" opacity="0.15" stroke="${accent}" stroke-width="6"/>
        <circle cx="510" cy="422" r="8" fill="${accent}"/>
        <line x1="280" y1="430" x2="390" y2="430" stroke="${accent}" stroke-width="8" stroke-linecap="round" opacity="0.45"/>
        <line x1="280" y1="465" x2="360" y2="465" stroke="${accent}" stroke-width="8" stroke-linecap="round" opacity="0.35"/>
      `;
    case "polo":
      return `
        <path d="M400 220 L330 260 L260 320 L305 365 L335 335 L335 585 L465 585 L465 335 L495 365 L540 320 L470 260 Z" fill="#FFFFFF" stroke="${accent}" stroke-width="12" stroke-linejoin="round"/>
        <path d="M365 240 L400 320 L435 240" fill="${accent}" opacity="0.10" stroke="${accent}" stroke-width="8"/>
        <path d="M385 255 L365 300 L400 325 L435 300 L415 255" fill="#FFFFFF" stroke="${accent}" stroke-width="6"/>
        <line x1="400" y1="325" x2="400" y2="380" stroke="${accent}" stroke-width="6"/>
        <circle cx="400" cy="355" r="5" fill="${accent}"/>
        <path d="M305 365 L335 335 L335 390" fill="none" stroke="${accent}" stroke-width="6" opacity="0.35"/>
        <path d="M495 365 L465 335 L465 390" fill="none" stroke="${accent}" stroke-width="6" opacity="0.35"/>
      `;
    case "flask":
      return `
        <rect x="345" y="190" width="110" height="55" rx="16" fill="${accent}" opacity="0.20" stroke="${accent}" stroke-width="8"/>
        <rect x="330" y="235" width="140" height="35" rx="10" fill="#FFFFFF" stroke="${accent}" stroke-width="8"/>
        <rect x="320" y="270" width="160" height="340" rx="42" fill="#FFFFFF" stroke="${accent}" stroke-width="12"/>
        <rect x="345" y="330" width="110" height="170" rx="20" fill="${accent}" opacity="0.10"/>
        <line x1="360" y1="360" x2="440" y2="360" stroke="${accent}" stroke-width="8" stroke-linecap="round" opacity="0.35"/>
        <line x1="360" y1="470" x2="440" y2="470" stroke="${accent}" stroke-width="8" stroke-linecap="round" opacity="0.35"/>
        <path d="M500 360 C545 390 545 450 500 480" fill="none" stroke="${accent}" stroke-width="10" stroke-linecap="round" opacity="0.35"/>
      `;
  }
  return "";
}

function buildSvg(spec: ImageSpec): string {
  const title = escapeXml(spec.title);
  const subtitle = escapeXml(spec.subtitle);
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="800" height="800" viewBox="0 0 800 800" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${spec.bgTop}"/>
      <stop offset="100%" stop-color="${spec.bgBottom}"/>
    </linearGradient>
  </defs>
  <rect width="800" height="800" rx="48" fill="url(#bg)"/>
  <circle cx="400" cy="400" r="250" fill="${spec.accentSoft}" opacity="0.75"/>
  <circle cx="400" cy="400" r="185" fill="#FFFFFF" opacity="0.72"/>
  ${iconMarkup(spec.icon, spec.accent)}
  <text x="400" y="675" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="40" font-weight="700" fill="#1F2937">${title}</text>
  <text x="400" y="718" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="20" font-weight="500" fill="#4B5563">${subtitle}</text>
  <text x="400" y="86" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="18" font-weight="700" letter-spacing="4" fill="${spec.accent}">DZKOM DEMO PRODUCT</text>
</svg>`;
}

async function generateImages(outputDir: string): Promise<string[]> {
  mkdirSync(outputDir, { recursive: true });
  const generated: string[] = [];

  for (const spec of IMAGE_SPECS) {
    const outPath = path.join(outputDir, spec.fileName);
    const svg = buildSvg(spec);
    await sharp(Buffer.from(svg)).webp({ quality: 90 }).toFile(outPath);
    generated.push(outPath);
  }

  return generated;
}

function asProducts(): ProductSeed[] {
  return productsJson as ProductSeed[];
}

function asOrders(): OrderSeed[] {
  return ordersJson as OrderSeed[];
}

async function resolveDefaultShopId(): Promise<number> {
  const named = await prisma.shop.findFirst({
    where: { OR: [{ slug: "dzkom" }, { name: "DZKOM" }] },
    select: { id: true },
  });
  if (named) return named.id;
  const first = await prisma.shop.findFirst({ select: { id: true }, orderBy: { id: "asc" } });
  if (!first) throw new Error("No shop found. Create a shop before replacing demo data.");
  return first.id;
}

function assertValidOrders(products: ProductSeed[], orders: OrderSeed[]): void {
  const slugs = new Set(products.map((p) => p.slug));
  for (const order of orders) {
    if (!/^\d{6,}$/.test(order.orderNumber)) {
      throw new Error(`Order ${order.orderNumber} must be numeric (6+ digits).`);
    }
    let subtotal = 0;
    for (const item of order.items) {
      if (!slugs.has(item.productSlug)) {
        throw new Error(`Order ${order.orderNumber} references unknown product ${item.productSlug}`);
      }
      subtotal += item.quantity * item.unitPrice;
    }
    if (subtotal !== order.subtotal || subtotal + order.deliveryCharge !== order.total) {
      throw new Error(`Order ${order.orderNumber} totals do not match items.`);
    }
  }
}

async function replaceShopDemoData(shopId: number): Promise<void> {
  const products = asProducts();
  const orders = asOrders();
  assertValidOrders(products, orders);

  await prisma.$transaction(async (tx) => {
    const oldProducts = await tx.product.findMany({
      where: { shopId },
      select: { id: true, slug: true },
    });
    const oldOrders = await tx.order.findMany({
      where: { shopId },
      select: { id: true, orderNumber: true },
    });

    // Delete orders for this shop first (cascades remove order_items/shipments; sms_logs.order_id set null).
    await tx.order.deleteMany({ where: { shopId } });

    // Delete all old products for this shop (reviews cascade; no order_items remain for this shop).
    await tx.product.deleteMany({ where: { shopId } });

    // Ensure clean demo catalog categories/brands exist (optional but useful).
    const categoryNames = Array.from(new Set(products.map((p) => p.category)));
    for (const name of categoryNames) {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
      const existing = await tx.category.findFirst({ where: { shopId, slug } });
      if (!existing) {
        await tx.category.create({
          data: { shopId, name, slug, isActive: true },
        });
      }
    }

    const brandNames = Array.from(new Set(products.map((p) => p.brand_name)));
    for (const name of brandNames) {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
      const existing = await tx.brand.findFirst({ where: { shopId, slug } });
      if (!existing) {
        await tx.brand.create({
          data: { shopId, name, slug, isActive: true },
        });
      }
    }

    const createdProducts = new Map<string, Product>();
    for (const p of products) {
      const created = await tx.product.create({
        data: {
          shopId,
          slug: p.slug,
          name: p.name,
          brandName: p.brand_name,
          category: p.category,
          currentPrice: p.price.current,
          regularPrice: p.price.regular,
          discountPercent: p.price.discount_percent,
          inStock: p.in_stock,
          isActive: p.isActive,
          stockQuantity: p.stock_quantity,
          images: p.images,
          badge: p.badge ?? null,
          shortDescription: p.short_description,
          description: p.description,
          specifications: p.specs as unknown as Prisma.InputJsonValue,
          orderFormConfig: p.order_form ?? Prisma.DbNull,
        },
      });
      createdProducts.set(created.slug, created);
    }

    let maxSeq = 0;
    for (const order of orders) {
      const seq = Number(order.orderNumber.slice(-5));
      if (Number.isInteger(seq) && seq > maxSeq) maxSeq = seq;

      const items = order.items.map((item) => {
        const product = createdProducts.get(item.productSlug);
        if (!product) {
          throw new Error(`Missing created product for ${item.productSlug}`);
        }
        return {
          productId: product.id,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          lineTotal: item.quantity * item.unitPrice,
        };
      });

      await tx.order.create({
        data: {
          orderNumber: order.orderNumber,
          shopId,
          customerName: order.customerName,
          customerPhone: order.customerPhone,
          customerAddress: order.customerAddress,
          notes: order.notes ?? null,
          deliveryArea: order.deliveryArea,
          deliveryCharge: order.deliveryCharge,
          subtotal: order.subtotal,
          total: order.total,
          paymentMethod: order.paymentMethod,
          paymentStatus: order.paymentStatus,
          status: order.status,
          createdAt: new Date(order.createdAt),
          items: { create: items },
        },
      });
    }

    await tx.shop.update({
      where: { id: shopId },
      data: { lastOrderSeq: maxSeq },
    });

    console.log(`Shop ${shopId}: removed ${oldOrders.length} old order(s), ${oldProducts.length} old product(s).`);
    console.log(`Shop ${shopId}: inserted ${products.length} demo products and ${orders.length} demo orders.`);
    console.log(`Shop ${shopId}: lastOrderSeq set to ${maxSeq}.`);
  });
}

async function main(): Promise<void> {
  const outputDir = path.resolve(import.meta.dirname, "../uploads/products");
  const generated = await generateImages(outputDir);
  console.log(`Generated ${generated.length} demo images in ${outputDir}:`);
  for (const file of generated) console.log(` - ${path.basename(file)}`);

  const shopId = await resolveDefaultShopId();
  console.log(`Replacing demo data for shopId=${shopId}...`);
  await replaceShopDemoData(shopId);

  const productCount = await prisma.product.count({ where: { shopId } });
  const orderCount = await prisma.order.count({ where: { shopId } });
  const shop = await prisma.shop.findUnique({ where: { id: shopId }, select: { lastOrderSeq: true } });
  const sampleNext = formatShopOrderNumber(shopId, (shop?.lastOrderSeq ?? 0) + 1);
  console.log(`Verification: products=${productCount}, orders=${orderCount}, lastOrderSeq=${shop?.lastOrderSeq ?? 0}, nextOrder=${sampleNext}`);
}

main()
  .catch((error) => {
    console.error("replaceDemoProducts failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
