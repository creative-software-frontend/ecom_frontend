/* ================================================================
   Deterministic AI Studio content adapter.

   Pure, side-effect-free templates only — zero external LLM calls.
   Idea cards are derived exclusively from the shop's real product
   rows passed in by the controller.
   ================================================================ */

export type AiWriteMode = "ad_copy" | "video_script" | "hooks";
export type AiAngle =
  | "offer"
  | "problem_solution"
  | "social_proof"
  | "urgency"
  | "story";
export type AiLanguage = "bangla_english" | "bangla" | "english";
export type AiTone = "friendly" | "premium" | "funny" | "urgent";
export type AiIdeaKind = "best_seller" | "low_stock" | "season";

export type AiProductSnapshot = {
  id: number;
  name: string;
  category: string;
  currentPrice: number;
  stockQuantity: number;
  salesCount: number;
  isFeatured: boolean;
  stockAlertQty: number | null;
  images: unknown;
};

export type GeneratedDraft = {
  mode: AiWriteMode;
  productId: number | null;
  productName: string;
  angle: AiAngle;
  language: AiLanguage;
  tone: AiTone;
  title: string;
  body: string;
  createdAt: string;
};

export type AiIdeaCard = {
  id: string;
  kind: AiIdeaKind;
  productId: number;
  title: string;
  description: string;
  allowPictures: boolean;
  product: {
    id: number;
    name: string;
    category: string;
    priceBdt: number;
    stock: number;
    salesCount: number;
  };
};

export type GenerateAiDraftsInput = {
  mode: AiWriteMode;
  productId: number | null;
  productName: string;
  currentPrice: number | null;
  topic: string;
  angle: AiAngle;
  language: AiLanguage;
  tone: AiTone;
  count: 1 | 3 | 5;
};

/** UTC calendar date key used for daily quota and dismissal scoping. */
export function utcDateKey(date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

type IdeaCandidate = { kind: AiIdeaKind; product: AiProductSnapshot };

function byId(a: AiProductSnapshot, b: AiProductSnapshot): number {
  return a.id - b.id;
}

function makeCard(candidate: IdeaCandidate): AiIdeaCard {
  const { kind, product } = candidate;
  const ideaKey = `${kind}:${product.id}`;
  const title =
    kind === "best_seller"
      ? `Best Seller: ${product.name}`
      : kind === "low_stock"
        ? `Low Stock: ${product.name}`
        : product.isFeatured
          ? `Featured Pick: ${product.name}`
          : `Season Pick: ${product.name}`;

  const description =
    kind === "best_seller"
      ? `${product.salesCount} sales in ${product.category}. Build a proven offer ad around this customer favourite.`
      : kind === "low_stock"
        ? `Only ${product.stockQuantity} left in stock. Run a short urgency campaign before it sells out.`
        : `${product.name} is ready for a fresh ${product.category} story at ৳${product.currentPrice}.`;

  return {
    id: ideaKey,
    kind,
    productId: product.id,
    title,
    description,
    allowPictures: true,
    product: {
      id: product.id,
      name: product.name,
      category: product.category,
      priceBdt: product.currentPrice,
      stock: product.stockQuantity,
      salesCount: product.salesCount,
    },
  };
}

/**
 * Build up to 4 idea cards from real shop products. Batch "b" rotates the
 * candidate order so a refresh surfaces alternate cards when enough products
 * exist, while every card stays tied to a real product in the shop.
 */
export function buildIdeasFromProducts(
  products: readonly AiProductSnapshot[],
  batch: "a" | "b",
): AiIdeaCard[] {
  const bestSellers = [...products]
    .sort((a, b) => b.salesCount - a.salesCount || byId(a, b))
    .slice(0, 3)
    .map((product): IdeaCandidate => ({ kind: "best_seller", product }));

  const lowStock = products
    .filter((product) => product.stockQuantity <= (product.stockAlertQty ?? 5))
    .sort((a, b) => a.stockQuantity - b.stockQuantity || byId(a, b))
    .slice(0, 3)
    .map((product): IdeaCandidate => ({ kind: "low_stock", product }));

  const seasonal = [...products]
    .sort(
      (a, b) =>
        Number(b.isFeatured) - Number(a.isFeatured) ||
        b.salesCount - a.salesCount ||
        byId(a, b),
    )
    .slice(0, 3)
    .map((product): IdeaCandidate => ({ kind: "season", product }));

  const interleaved: IdeaCandidate[] = [];
  for (let slot = 0; slot < 3; slot += 1) {
    for (const group of [bestSellers, lowStock, seasonal]) {
      const candidate = group[slot];
      if (candidate) interleaved.push(candidate);
    }
  }

  const ordered =
    batch === "b" && interleaved.length > 1
      ? [...interleaved.slice(1), ...interleaved.slice(0, 1)]
      : interleaved;

  const seen = new Set<string>();
  const cards: AiIdeaCard[] = [];
  for (const candidate of ordered) {
    const key = `${candidate.kind}:${candidate.product.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    cards.push(makeCard(candidate));
    if (cards.length === 4) break;
  }
  return cards;
}

const ANGLE_LINES: Record<AiLanguage, Record<AiAngle, string>> = {
  bangla_english: {
    offer: "Special offer price today — কম দামে সেরা কোয়ালিটি।",
    problem_solution: "সমস্যার সহজ সমাধান — এখনই অর্ডার করুন।",
    social_proof: "Customers are loving it — অনেক ক্রেতা ইতিমধ্যে অর্ডার করেছেন।",
    urgency: "Limited stock — স্টক শেষ হওয়ার আগেই নিন।",
    story: "একটি ছোট গল্প, যা শুরু হয়েছে আপনার পছন্দ থেকে।",
  },
  bangla: {
    offer: "আজকের বিশেষ অফার দামে পেয়ে যান সেরা পণ্যটি।",
    problem_solution: "আপনার দৈনন্দিন সমস্যার সহজ ও নির্ভরযোগ্য সমাধান।",
    social_proof: "হাজারো ক্রেতা ইতিমধ্যে এই পণ্যটি ব্যবহার করছেন।",
    urgency: "সীমিত স্টক — শেষ হওয়ার আগেই অর্ডার করুন।",
    story: "প্রথম দিন থেকে ক্রেতাদের ভালোবাসা পেয়েছে এই পণ্যটি।",
  },
  english: {
    offer: "A special offer price for a limited time — great value, no compromise.",
    problem_solution: "A simple, dependable fix for the problem you face every day.",
    social_proof: "Loved by shoppers across Bangladesh — join the happy customers.",
    urgency: "Limited stock available — order before this batch is gone.",
    story: "A small product story that started with one happy customer.",
  },
};

const TONE_LINES: Record<AiLanguage, Record<AiTone, string>> = {
  bangla_english: {
    friendly: "Friendly note: ক্যাশ অন ডেলিভারিতে সহজেই অর্ডার করুন।",
    premium: "Curated for you — দামের চেয়ে মান বেশি।",
    funny: "আপনার কার্টও কিছুটা হাসবে — অর্ডার করলেই বুঝবেন!",
    urgent: "দেরি করবেন না — আজকের স্টক শেষ হতে পারে।",
  },
  bangla: {
    friendly: "সহজভাবে অর্ডার করুন, ক্যাশ অন ডেলিভারি সুবিধা আছে।",
    premium: "মানের কথা ভাবলে, এটিই আপনার সঠিক পছন্দ।",
    funny: "দাম কম, মজা বেশি — একবার অর্ডার করেই দেখে নিন!",
    urgent: "এখনই অর্ডার করুন, নইলে স্টক শেষ হয়ে যাবে।",
  },
  english: {
    friendly: "Order easily with cash on delivery — we keep it simple for you.",
    premium: "Thoughtfully chosen for shoppers who value quality first.",
    funny: "Your cart called and said it needs this one. Just saying.",
    urgent: "Order today — this batch will not wait around.",
  },
};

const CTA_LINES: Record<AiLanguage, readonly string[]> = {
  bangla_english: [
    "অর্ডার করতে এখনই ক্লিক করুন — Cash on Delivery available.",
    "Send your name, phone and address to confirm your COD order.",
    "Tap to order now — দ্রুত ডেলিভারি, নিরাপদ ক্যাশ অন ডেলিভারি।",
    "DM us 'ORDER' and we will confirm your delivery slot.",
    "আজই অর্ডার কনফার্ম করুন — স্টক সীমিত।",
  ],
  bangla: [
    "এখনই অর্ডার করুন — ক্যাশ অন ডেলিভারি সুবিধা রয়েছে।",
    "আপনার নাম, ফোন ও ঠিকানা পাঠিয়ে অর্ডার কনফার্ম করুন।",
    "দ্রুত ডেলিভারি পেতে আজই অর্ডার দিন।",
    "'অর্ডার' লিখে আমাদের মেসেজ করুন, আমরা যোগাযোগ করব।",
    "স্টক থাকতেই অর্ডার কনফার্ম করুন।",
  ],
  english: [
    "Order now with cash on delivery — quick and simple.",
    "Send your name, phone and address to confirm your order.",
    "Tap to order today and get fast delivery to your doorstep.",
    "Message us 'ORDER' and we will confirm your delivery slot.",
    "Confirm your order today while stock lasts.",
  ],
};

const TITLE_TEMPLATES: Record<
  AiWriteMode,
  Record<AiLanguage, readonly string[]>
> = {
  ad_copy: {
    bangla_english: [
      "{name} — আজকের স্পেশাল অফার",
      "{name} দিয়েই শুরু হোক আপনার দিন",
      "কেন {name} সবচেয়ে ভালো পছন্দ?",
      "{name}: কম দামে বেশি মান",
      "অর্ডার করুন {name} — স্টক সীমিত",
    ],
    bangla: [
      "{name} — আজকের বিশেষ অফার",
      "{name} দিয়ে সহজ হোক আপনার দিন",
      "{name} কেন বেছে নেবেন?",
      "{name}: সুলভ দামে নির্ভরযোগ্য মান",
      "{name} — স্টক থাকতেই নিন",
    ],
    english: [
      "{name} — Today's Special Offer",
      "Meet {name}: Made For Everyday Use",
      "Why Shoppers Choose {name}",
      "{name}: Great Quality, Honest Price",
      "Order {name} Before Stock Runs Out",
    ],
  },
  video_script: {
    bangla_english: [
      "Reel Script 1: {name} Unboxing + Offer",
      "Reel Script 2: Problem → {name} Fix",
      "Reel Script 3: Customer Review Style",
      "Reel Script 4: 15-Second Urgency Clip",
      "Reel Script 5: Day-in-the-Life Story",
    ],
    bangla: [
      "ভিডিও স্ক্রিপ্ট ১: {name} আনবক্সিং",
      "ভিডিও স্ক্রিপ্ট ২: সমস্যা আর সমাধান",
      "ভিডিও স্ক্রিপ্ট ৩: ক্রেতার মতামত",
      "ভিডিও স্ক্রিপ্ট ৪: ১৫ সেকেন্ডের জরুরি অফার",
      "ভিডিও স্ক্রিপ্ট ৫: দৈনন্দিন গল্প",
    ],
    english: [
      "Reel Script 1: {name} Unboxing + Offer",
      "Reel Script 2: Problem → {name} Fix",
      "Reel Script 3: Customer Review Style",
      "Reel Script 4: 15-Second Urgency Clip",
      "Reel Script 5: Day-in-the-Life Story",
    ],
  },
  hooks: {
    bangla_english: [
      "Hook 1: {name} এখন ৳ Price-এ!",
      "Hook 2: একবার ব্যবহার করlé বুঝবেন",
      "Hook 3: ক্রেতারা কেন ফিরে আসছেন?",
      "Hook 4: স্টক শেষ হতে আর কতক্ষণ?",
      "Hook 5: {name} ছাড়া দিনটা অসম্পূর্ণ",
    ],
    bangla: [
      "হুক ১: {name} এখন স্পেশাল দামে!",
      "হুক ২: একবার ব্যবহার করলেই বুঝবেন",
      "হুক ৩: ক্রেতারা কেন আবার অর্ডার করছেন?",
      "হুক ৪: স্টক কতটা বাকি আছে?",
      "হুক ৫: {name} না থাকলে দিনটা অসম্পূর্ণ",
    ],
    english: [
      "Hook 1: {name} at ৳{price} Today Only",
      "Hook 2: Try {name} Once, You'll Know Why",
      "Hook 3: Why Shoppers Keep Reordering",
      "Hook 4: How Long Will This Stock Last?",
      "Hook 5: Your Day Needs {name}",
    ],
  },
};

function formatPriceLine(
  currentPrice: number | null,
  language: AiLanguage,
): string {
  if (currentPrice === null || currentPrice <= 0) return "";
  const price = `৳${currentPrice}`;
  if (language === "bangla") return `মূল্য: ${price} (ক্যাশ অন ডেলিভারি)`;
  if (language === "bangla_english")
    return `Price: ${price} — ক্যাশ অন ডেলিভারি সুবিধা আছে।`;
  return `Price: ${price} with cash on delivery.`;
}

function buildBody(
  input: GenerateAiDraftsInput,
  variant: number,
  priceLine: string,
  topicLine: string,
  angleLine: string,
  toneLine: string,
  cta: string,
): string {
  const name = input.productName;
  const hook = ANGLE_LINES[input.language][input.angle];

  if (input.mode === "ad_copy") {
    return [
      `${name} — ${angleLine.trim()}`,
      priceLine || topicLine || hook,
      topicLine && priceLine ? topicLine : "",
      toneLine,
      cta,
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (input.mode === "video_script") {
    const scene =
      input.language === "bangla"
        ? [
            `[Scene 1 · 0-3s] ক্যামেরায় ${name} দেখিয়ে প্রশ্ন: "${topicLine || hook}"`,
            `[Scene 2 · 3-8s] পণ্যের ব্যবহার দেখান + টেক্সট: "${angleLine.trim()}"`,
            `[Scene 3 · 8-12s] দাম ও অফার: "${priceLine || hook}"`,
            `[Scene 4 · 12-15s] ${toneLine} ${cta}`,
          ]
        : input.language === "bangla_english"
          ? [
              `[Scene 1 · 0-3s] Show ${name} on camera: "${topicLine || hook}"`,
              `[Scene 2 · 3-8s] Quick demo + caption: "${angleLine.trim()}"`,
              `[Scene 3 · 8-12s] Offer card: "${priceLine || hook}"`,
              `[Scene 4 · 12-15s] ${toneLine} ${cta}`,
            ]
          : [
              `[Scene 1 · 0-3s] Open on ${name}: "${topicLine || hook}"`,
              `[Scene 2 · 3-8s] Show the product in use + caption: "${angleLine.trim()}"`,
              `[Scene 3 · 8-12s] Price reveal: "${priceLine || hook}"`,
              `[Scene 4 · 12-15s] ${toneLine} ${cta}`,
            ];
    const caption =
      input.language === "bangla"
        ? `ক্যাপশন (ভার্সন ${variant + 1}): ${name} • ${angleLine.trim()} ${cta}`
        : `Caption (variation ${variant + 1}): ${name} • ${angleLine.trim()} ${cta}`;
    return [...scene, "", caption].join("\n");
  }

  // hooks — five short opening lines with a supporting follow-up
  const openings =
    input.language === "bangla"
      ? [
          `এই ${name} এখন ${priceLine || "আজকের স্পেশাল দামে"}!`,
          `${topicLine || angleLine.trim()} — ${name} দিয়েই সম্ভব।`,
          `ক্রেতারা ${name} কেন এত পছন্দ করছেন? ${angleLine.trim()}`,
          `${name} স্টক শেষ হওয়ার আগেই নিন। ${angleLine.trim()}`,
          `${name} ছাড়া আপনার দিনটা কেমন লাগবে?`,
        ]
      : input.language === "bangla_english"
        ? [
            `${name} এখন ${priceLine || "স্পেশাল অফারে"}!`,
            `${topicLine || angleLine.trim()} — ${name} দিয়েই শুরু করুন।`,
            `ক্রেতারা কেন ${name} ফিরে ফিরে কিনছেন? ${angleLine.trim()}`,
            `${name} স্টক শেষ হতে পারে আজই। ${angleLine.trim()}`,
            `${name} ছাড়া দিনটা কেমন হয়?`,
          ]
        : [
            `${name} at ${priceLine || "a special price"} — today only!`,
            `${topicLine || angleLine.trim()} — ${name} makes it happen.`,
            `Why do shoppers keep coming back to ${name}? ${angleLine.trim()}`,
            `${name} could sell out today. ${angleLine.trim()}`,
            `Imagine your day without ${name}.`,
          ];
  return [
    `Hook ${variant + 1}: ${openings[variant] ?? openings[0] ?? name}`,
    toneLine,
    cta,
  ].join("\n");
}

/** Generate exactly `count` deterministic drafts (count is 1, 3, or 5). */
export function generateAiDrafts(input: GenerateAiDraftsInput): GeneratedDraft[] {
  const createdAt = new Date().toISOString();
  const productName = input.productName || input.topic || "Your product";
  const priceLine = formatPriceLine(input.currentPrice, input.language);
  const topicLine = input.topic
    ? input.language === "english"
      ? `Highlight: ${input.topic}`
      : input.language === "bangla"
        ? `বিশেষত্ব: ${input.topic}`
        : `Highlight: ${input.topic}`
    : "";
  const angleLine = ANGLE_LINES[input.language][input.angle];
  const toneLine = TONE_LINES[input.language][input.tone];
  const ctas = CTA_LINES[input.language];

  const drafts: GeneratedDraft[] = [];
  for (let index = 0; index < input.count; index += 1) {
    const variant = index % 5;
    const rawTitle = TITLE_TEMPLATES[input.mode][input.language][variant] ?? productName;
    const title = rawTitle
      .replace("{name}", productName)
      .replace("{price}", input.currentPrice !== null ? `৳${input.currentPrice}` : "");
    const cta = ctas[variant] ?? ctas[0] ?? "";

    drafts.push({
      mode: input.mode,
      productId: input.productId,
      productName,
      angle: input.angle,
      language: input.language,
      tone: input.tone,
      title: title.slice(0, 200),
      body: buildBody(
        input,
        variant,
        priceLine,
        topicLine,
        angleLine,
        toneLine,
        cta,
      ),
      createdAt,
    });
  }
  return drafts;
}
