export type AiStudioTab =
  | "today"
  | "write"
  | "creative-kit"
  | "ad-doctor"
  | "library"
  | "settings"

export type WriteMode = "ad_copy" | "video_script" | "hooks"

export type Angle =
  | "offer"
  | "problem_solution"
  | "social_proof"
  | "urgency"
  | "story"

export type Language = "bangla_english" | "bangla" | "english"

export type Tone = "friendly" | "premium" | "funny" | "urgent"

export type MockProduct = {
  id: number
  name: string
  category: string
  priceBdt: number
  stock: number
  salesLast7d: number
}

export type IdeaKind = "best_seller" | "low_stock" | "season"

export type IdeaCard = {
  id: string
  kind: IdeaKind
  productId?: number
  title: string
  description: string
  allowPictures: boolean
}

export type GeneratedItem = {
  id: string
  mode: WriteMode
  productName: string
  productId: number | null
  angle: Angle
  language: Language
  tone: Tone
  title: string
  body: string
  createdAt: string
}

export type LibraryItem = GeneratedItem & {
  savedAt: string
}

export const MOCK_PRODUCTS: MockProduct[] = [
  {
    id: 101,
    name: "Premium Cotton Panjabi",
    category: "Men's Fashion",
    priceBdt: 1450,
    stock: 4,
    salesLast7d: 38,
  },
  {
    id: 102,
    name: "Wireless Earbuds Pro",
    category: "Electronics",
    priceBdt: 2290,
    stock: 18,
    salesLast7d: 52,
  },
  {
    id: 103,
    name: "Organic Honey 500g",
    category: "Grocery",
    priceBdt: 650,
    stock: 3,
    salesLast7d: 27,
  },
  {
    id: 104,
    name: "Soft Lawn Three-Piece Set",
    category: "Women's Fashion",
    priceBdt: 1890,
    stock: 22,
    salesLast7d: 41,
  },
  {
    id: 105,
    name: "Minimal Leather Wallet",
    category: "Accessories",
    priceBdt: 890,
    stock: 9,
    salesLast7d: 19,
  },
]

export const TODAY_IDEAS_A: IdeaCard[] = [
  {
    id: "idea-best-1",
    kind: "best_seller",
    productId: 102,
    title: "Your best seller is hot right now",
    description:
      "Wireless Earbuds Pro sold 52 units in the last 7 days. Turn that momentum into a quick offer post.",
    allowPictures: true,
  },
  {
    id: "idea-low-1",
    kind: "low_stock",
    productId: 101,
    title: "Low stock — create urgency before it’s gone",
    description:
      "Premium Cotton Panjabi has only 4 pieces left. A limited-stock post can push fast decisions.",
    allowPictures: true,
  },
  {
    id: "idea-season-1",
    kind: "season",
    productId: 104,
    title: "Seasonal pick for this week",
    description:
      "Soft Lawn Three-Piece Set fits the warm-weather trend. Share a comfort + style angle for daily wear.",
    allowPictures: true,
  },
  {
    id: "idea-low-2",
    kind: "low_stock",
    productId: 103,
    title: "Restock alert content opportunity",
    description:
      "Organic Honey 500g is down to 3 jars. A trust-focused post can clear the remaining stock quickly.",
    allowPictures: false,
  },
]

export const TODAY_IDEAS_B: IdeaCard[] = [
  {
    id: "idea-best-2",
    kind: "best_seller",
    productId: 104,
    title: "Best seller deserves a fresh angle",
    description:
      "Soft Lawn Three-Piece Set is moving fast with 41 sales this week. Try a social-proof style ad.",
    allowPictures: true,
  },
  {
    id: "idea-season-2",
    kind: "season",
    productId: 105,
    title: "Gift-ready item to highlight",
    description:
      "Minimal Leather Wallet is an easy gift pick. A short story-style post can make it feel personal.",
    allowPictures: true,
  },
  {
    id: "idea-low-3",
    kind: "low_stock",
    productId: 101,
    title: "Last pieces — make it feel exclusive",
    description:
      "Only 4 Premium Cotton Panjabi left. Use a premium urgency angle with clear COD call-to-action.",
    allowPictures: true,
  },
  {
    id: "idea-best-3",
    kind: "best_seller",
    productId: 102,
    title: "Turn reviews into a hook",
    description:
      "Wireless Earbuds Pro is your weekly winner. A problem-to-solution hook can attract new buyers.",
    allowPictures: false,
  },
]

export function getProductById(id: number | null | undefined): MockProduct | undefined {
  if (id == null) return undefined
  return MOCK_PRODUCTS.find((product) => product.id === id)
}

export function formatBdt(amount: number): string {
  return `৳${amount.toLocaleString("en-BD")}`
}

export function angleLabel(angle: Angle): string {
  const labels: Record<Angle, string> = {
    offer: "Offer",
    problem_solution: "Problem → Solution",
    social_proof: "Social proof",
    urgency: "Urgency",
    story: "Story",
  }
  return labels[angle]
}

export function languageLabel(language: Language): string {
  const labels: Record<Language, string> = {
    bangla_english: "Bangla + English",
    bangla: "Bangla",
    english: "English",
  }
  return labels[language]
}

export function toneLabel(tone: Tone): string {
  const labels: Record<Tone, string> = {
    friendly: "Friendly",
    premium: "Premium",
    funny: "Funny",
    urgent: "Urgent",
  }
  return labels[tone]
}

export function modeLabel(mode: WriteMode): string {
  const labels: Record<WriteMode, string> = {
    ad_copy: "Ad copy",
    video_script: "Video script",
    hooks: "Hooks",
  }
  return labels[mode]
}

export type GenerateMockInput = {
  mode: WriteMode
  productId: number | null
  topic: string
  angle: Angle
  language: Language
  tone: Tone
  count: 1 | 3 | 5
}

type Template = {
  title: string
  body: (ctx: TemplateContext) => string
}

type TemplateContext = {
  productName: string
  priceLine: string
  topicLine: string
  topicPhrase: string
}

function buildContext(input: GenerateMockInput): TemplateContext {
  const product = getProductById(input.productId)
  const productName = product ? product.name : "your offer"
  const priceLine = product
    ? `Price: ${formatBdt(product.priceBdt)}. Cash on Delivery available.`
    : "Cash on Delivery available across Bangladesh."
  const trimmedTopic = input.topic.trim()
  const topicLine = trimmedTopic ? `Focus: ${trimmedTopic}.` : ""
  const topicPhrase = trimmedTopic || "a special offer for your customers"
  return { productName, priceLine, topicLine, topicPhrase }
}

function englishAdTemplates(ctx: TemplateContext, angle: Angle, tone: Tone): Template[] {
  const toneOpen: Record<Tone, string> = {
    friendly: `Looking for something you'll love?`,
    premium: `Upgrade your everyday with a premium choice.`,
    funny: `Your "I deserve this" moment has arrived.`,
    urgent: `Don't wait — this one moves fast.`,
  }
  const angleLine: Record<Angle, string> = {
    offer: `Get ${ctx.productName} at a great value today.`,
    problem_solution: `Tired of compromises? ${ctx.productName} is the simple fix.`,
    social_proof: `Customers are loving ${ctx.productName} this week.`,
    urgency: `Stock is limited for ${ctx.productName} — grab yours now.`,
    story: `Imagine your day getting easier with ${ctx.productName}.`,
  }
  return [
    {
      title: "Ready-to-post ad",
      body: () =>
        `${toneOpen[tone]}\n\n${angleLine[angle]}\n${ctx.topicLine ? `${ctx.topicLine}\n` : ""}${ctx.priceLine}\n\nInbox us to order or comment "Order" — we’ll confirm fast!`,
    },
    {
      title: "Short & punchy ad",
      body: () =>
        `${ctx.productName} — made for you.\n${angleLine[angle]}\n${ctx.priceLine}\n\nOrder now on Cash on Delivery. Message us today!`,
    },
    {
      title: "Benefit-led ad",
      body: () =>
        `Why ${ctx.productName}?\n• Trusted by happy customers\n• Great value for your money\n• Easy Cash on Delivery\n\n${ctx.topicLine ? `${ctx.topicLine}\n` : ""}Tap "Message" to place your order.`,
    },
    {
      title: "Question hook ad",
      body: () =>
        `Still thinking about ${ctx.productName}?\n\n${angleLine[angle]}\n${ctx.priceLine}\n\nSend us a message — we’ll help you pick the right one.`,
    },
    {
      title: "COD-friendly closer",
      body: () =>
        `${toneOpen[tone]}\n${ctx.productName} is ready for you.\n${ctx.topicLine ? `${ctx.topicLine}\n` : ""}${ctx.priceLine}\n\nNo advance needed. Order on Cash on Delivery today!`,
    },
  ]
}

function banglaAdTemplates(ctx: TemplateContext, angle: Angle, tone: Tone): Template[] {
  const toneOpen: Record<Tone, string> = {
    friendly: `আপনার জন্য একটা সুন্দর খবর!`,
    premium: `প্রিমিয়াম মানের একটি বাছাই।`,
    funny: `নিজেকে একটু খুশি করার সময় তো হয়েছেই!`,
    urgent: `দেরি করবেন না — স্টক শেষ হয়ে যাচ্ছে!`,
  }
  const angleLine: Record<Angle, string> = {
    offer: `${ctx.productName} এখন দারুণ দামে পাচ্ছেন।`,
    problem_solution: `দৈনন্দিন ঝামেলা কমাতে ${ctx.productName} হতে পারে আপনার সেরা সমাধান।`,
    social_proof: `এই সপ্তাহে অনেক গ্রাহক ${ctx.productName} নিচ্ছেন।`,
    urgency: `${ctx.productName} এর স্টক সীমিত — এখনই অর্ডার করুন।`,
    story: `${ctx.productName} আপনার দিনটাকে আরও সহজ করে তুলবে।`,
  }
  return [
    {
      title: "ফেসবুক পোস্ট কপি",
      body: () =>
        `${toneOpen[tone]}\n\n${angleLine[angle]}\n${ctx.topicLine ? `${ctx.topicLine}\n` : ""}${ctx.priceLine}\n\nঅর্ডার করতে ইনবক্স করুন বা "Order" লিখে কমেন্ট করুন। ক্যাশ অন ডেলিভারি available!`,
    },
    {
      title: "ছোট ও সরাসরি কপি",
      body: () =>
        `${ctx.productName} — আপনার জন্য সেরা পছন্দ।\n${angleLine[angle]}\n${ctx.priceLine}\n\nআজই মেসেজ করুন, ক্যাশ অন ডেলিভারিতে অর্ডার নিন।`,
    },
    {
      title: "বেনিফিট ফোকাস কপি",
      body: () =>
        `কেন ${ctx.productName} নেবেন?\n• বিশ্বস্ত মান\n• বাজেটের মধ্যে সেরা দাম\n• ক্যাশ অন ডেলিভারি সুবিধা\n\n${ctx.topicLine ? `${ctx.topicLine}\n` : ""}অর্ডার করতে এখনই মেসেজ করুন।`,
    },
    {
      title: "প্রশ্ন হুক কপি",
      body: () =>
        `${ctx.productName} নিয়ে এখনও ভাবছেন?\n\n${angleLine[angle]}\n${ctx.priceLine}\n\nইনবক্স করুন — আমরা সাহায্য করব।`,
    },
    {
      title: "COD ক্লোজার কপি",
      body: () =>
        `${toneOpen[tone]}\n${ctx.productName} প্রস্তুত আপনার জন্য।\n${ctx.topicLine ? `${ctx.topicLine}\n` : ""}${ctx.priceLine}\n\nঅগ্রিম টাকা লাগবে না। ক্যাশ অন ডেলিভারিতে অর্ডার করুন!`,
    },
  ]
}

function mixedAdTemplates(ctx: TemplateContext, angle: Angle, tone: Tone): Template[] {
  const toneOpen: Record<Tone, string> = {
    friendly: `Hey! আপনার জন্য perfect একটা pick আছে।`,
    premium: `Premium quality, premium feel — ${ctx.productName}.`,
    funny: `Self-love এর budget friendly version চলে এসেছে!`,
    urgent: `Hurry up! ${ctx.productName} এর stock limited।`,
  }
  const angleLine: Record<Angle, string> = {
    offer: `${ctx.productName} এখন best value তে পাচ্ছেন।`,
    problem_solution: `Problem আর না — ${ctx.productName} is the easy solution.`,
    social_proof: `এই সপ্তাহে অনেকেই ${ctx.productName} নিয়ে খুশি।`,
    urgency: `Limited stock! ${ctx.productName} শেষ হওয়ার আগে নিন।`,
    story: `একটা small upgrade, বড় comfort — ${ctx.productName}.`,
  }
  return [
    {
      title: "Mixed ready-to-post",
      body: () =>
        `${toneOpen[tone]}\n\n${angleLine[angle]}\n${ctx.topicLine ? `${ctx.topicLine}\n` : ""}${ctx.priceLine}\n\nInbox করুন বা "Order" comment করুন — Cash on Delivery available!`,
    },
    {
      title: "Short mixed hook",
      body: () =>
        `${ctx.productName} = smart choice.\n${angleLine[angle]}\n${ctx.priceLine}\n\nMessage now, COD te order confirm করুন।`,
    },
    {
      title: "Benefit mixed ad",
      body: () =>
        `Why everyone loves ${ctx.productName}?\n• Quality you can trust\n• Priceটা budget friendly\n• Cash on Delivery easy\n\n${ctx.topicLine ? `${ctx.topicLine}\n` : ""}Order করতে inbox করুন আজই।`,
    },
    {
      title: "Question mixed ad",
      body: () =>
        `এখনও ${ctx.productName} cart এ পড়ে আছে?\n\n${angleLine[angle]}\n${ctx.priceLine}\n\nInbox us — আমরা details দিয়ে help করব।`,
    },
    {
      title: "COD closer mixed",
      body: () =>
        `${toneOpen[tone]}\n${ctx.productName} ready for delivery.\n${ctx.topicLine ? `${ctx.topicLine}\n` : ""}${ctx.priceLine}\n\nNo advance. শুধু Cash on Delivery তে order করুন!`,
    },
  ]
}

function scriptTemplates(ctx: TemplateContext, language: Language): Template[] {
  if (language === "bangla") {
    return [
      {
        title: "১৫-সেকেন্ড ভিডিও স্ক্রিপ্ট",
        body: () =>
          `[Hook — 0-3s]\n"${ctx.productName} দেখেছেন? এটা এখন সবার পছন্দ!"\n\n[Problem/Value — 3-10s]\n"দৈনন্দিন ব্যবহারে মান ও আরাম — দুটোই পাবেন। ${ctx.topicPhrase} নিয়ে এটা দারুণ।"\n\n[CTA — 10-15s]\n"${ctx.priceLine} এখনই ইনবক্স করুন, ক্যাশ অন ডেলিভারি available।"`,
      },
      {
        title: "UGC স্টাইল স্ক্রিপ্ট",
        body: () =>
          `[Hook]\n"আমি সত্যি বলছি, ${ctx.productName} use করে ভালো লেগেছে।"\n\n[Body]\n"Quality ভালো, price reasonable, আর delivery ও smooth।"\n\n[CTA]\n"আপনিও নিতে চাইলে পেজে মেসেজ করুন — COD আছে।"`,
      },
      {
        title: "অফার স্ক্রিপ্ট",
        body: () =>
          `[Hook]\n"আজকের সেরা deal — ${ctx.productName}!"\n\n[Body]\n"${ctx.topicLine || "Limited time offer চলছে।"} ${ctx.priceLine}"\n\n[CTA]\n"Comment করুন 'Order' বা inbox করুন এখনই।"`,
      },
      {
        title: "স্টোরি স্ক্রিপ্ট",
        body: () =>
          `[Hook]\n"একটা ছোট জিনিস, কিন্তু দিনে বড় পার্থক্য আনে।"\n\n[Body]\n"${ctx.productName} ঠিক সেটাই করে। দেখতেও ভালো, ব্যবহারেও সহজ।"\n\n[CTA]\n"অর্ডার করতে ইনবক্স করুন — ক্যাশ অন ডেলিভারি।"`,
      },
      {
        title: "বিফোর/আফটার স্ক্রিপ্ট",
        body: () =>
          `[Hook]\n"আগে আর পরে — পার্থক্যটা দেখুন।"\n\n[Body]\n"${ctx.productName} use করার পর experience টাই আলাদা। ${ctx.topicPhrase}."\n\n[CTA]\n"${ctx.priceLine} মেসেজ করুন আজই।"`,
      },
    ]
  }

  if (language === "english") {
    return [
      {
        title: "15-second video script",
        body: () =>
          `[Hook — 0-3s]\n"Stop scrolling — this is the ${ctx.productName} you’ve been looking for."\n\n[Value — 3-10s]\n"It’s practical, looks great, and customers are loving it. ${ctx.topicPhrase}."\n\n[CTA — 10-15s]\n"${ctx.priceLine} Message us now to order with Cash on Delivery."`,
      },
      {
        title: "UGC-style script",
        body: () =>
          `[Hook]\n"Okay, I have to show you this: ${ctx.productName}."\n\n[Body]\n"Quality is solid, price makes sense, and delivery was smooth."\n\n[CTA]\n"Want one? Send our page a message — COD is available."`,
      },
      {
        title: "Offer script",
        body: () =>
          `[Hook]\n"Today’s best pick: ${ctx.productName}."\n\n[Body]\n"${ctx.topicLine || "A great deal for a limited time."} ${ctx.priceLine}"\n\n[CTA]\n"Comment 'Order' or inbox us to confirm yours."`,
      },
      {
        title: "Story script",
        body: () =>
          `[Hook]\n"Small upgrade, big difference."\n\n[Body]\n"${ctx.productName} makes everyday life a little easier — and looks good doing it."\n\n[CTA]\n"Order now on Cash on Delivery. Link in inbox."`,
      },
      {
        title: "Before/after script",
        body: () =>
          `[Hook]\n"Before vs after — you’ll feel the difference."\n\n[Body]\n"${ctx.productName} solves the problem without the hassle. ${ctx.topicPhrase}."\n\n[CTA]\n"${ctx.priceLine} DM us to order today."`,
      },
    ]
  }

  return [
    {
      title: "15-second mixed script",
      body: () =>
        `[Hook — 0-3s]\n"Stop scrolling! ${ctx.productName} ta seriously ভালো।"\n\n[Value — 3-10s]\n"Quality, price, আর look — সব balance করা। ${ctx.topicPhrase}."\n\n[CTA — 10-15s]\n"${ctx.priceLine} Inbox করুন, Cash on Delivery available।"`,
    },
    {
      title: "UGC mixed script",
      body: () =>
        `[Hook]\n"Honestly, ${ctx.productName} use করে আমি impressed।"\n\n[Body]\n"Daily use এর জন্য perfect, আর price টাও reasonable।"\n\n[CTA]\n"Order করতে message করুন — COD আছে।"`,
    },
    {
      title: "Offer mixed script",
      body: () =>
        `[Hook]\n"Today’s hot pick: ${ctx.productName}!"\n\n[Body]\n"${ctx.topicLine || "Limited time offer চলছে।"} ${ctx.priceLine}"\n\n[CTA]\n"Comment 'Order' বা inbox করুন এখনই।"`,
    },
    {
      title: "Story mixed script",
      body: () =>
        `[Hook]\n"Small change, big difference।"\n\n[Body]\n"${ctx.productName} আপনার daily routine টা easier করে দেয়।"\n\n[CTA]\n"Cash on Delivery তে order করতে inbox করুন।"`,
    },
    {
      title: "Before/after mixed script",
      body: () =>
        `[Hook]\n"Before vs after — feel the difference।"\n\n[Body]\n"${ctx.productName} gives you the upgrade you needed. ${ctx.topicPhrase}."\n\n[CTA]\n"${ctx.priceLine} DM us today।"`,
    },
  ]
}

function hookTemplates(ctx: TemplateContext, language: Language): Template[] {
  if (language === "bangla") {
    return [
      { title: "হুক ১", body: () => `${ctx.productName} কেন এখন সবার পছন্দ? কারণটা simple।` },
      { title: "হুক ২", body: () => `এই একটা জিনিসই বদলে দিতে পারে আপনার daily routine — ${ctx.productName}।` },
      { title: "হুক ৩", body: () => `কম দামে ভালো জিনিস খুঁজছেন? ${ctx.productName} দেখুন।` },
      { title: "হুক ৪", body: () => `শেষ হওয়ার আগে নিন — ${ctx.productName} এর stock limited!` },
      { title: "হুক ৫", body: () => `গ্রাহকরা কেন বারবার ${ctx.productName} নিচ্ছেন? নিজেই দেখুন।` },
    ]
  }
  if (language === "english") {
    return [
      { title: "Hook 1", body: () => `Everyone is talking about ${ctx.productName} — here’s why.` },
      { title: "Hook 2", body: () => `One small upgrade that changes your day: ${ctx.productName}.` },
      { title: "Hook 3", body: () => `Looking for quality without overpaying? Meet ${ctx.productName}.` },
      { title: "Hook 4", body: () => `Before it sells out: ${ctx.productName} is back in demand.` },
      { title: "Hook 5", body: () => `Real customers, real love — ${ctx.productName} is winning this week.` },
    ]
  }
  return [
    { title: "Hook 1", body: () => `${ctx.productName} কেন এখন everyone’s favorite? Reasonটা simple।` },
    { title: "Hook 2", body: () => `One small upgrade, big difference — ${ctx.productName}.` },
    { title: "Hook 3", body: () => `Budget friendly but premium feel — ${ctx.productName} দেখুন।` },
    { title: "Hook 4", body: () => `Stock limited! ${ctx.productName} শেষ হওয়ার আগে grab করুন।` },
    { title: "Hook 5", body: () => `Customers বারবার কেন ${ctx.productName} choose করছে? See for yourself।` },
  ]
}

function pickTemplates(input: GenerateMockInput): Template[] {
  const ctx = buildContext(input)
  if (input.mode === "video_script") {
    return scriptTemplates(ctx, input.language)
  }
  if (input.mode === "hooks") {
    return hookTemplates(ctx, input.language)
  }
  // ad_copy
  if (input.language === "bangla") return banglaAdTemplates(ctx, input.angle, input.tone)
  if (input.language === "english") return englishAdTemplates(ctx, input.angle, input.tone)
  return mixedAdTemplates(ctx, input.angle, input.tone)
}

let mockSeq = 0
function nextId(prefix: string): string {
  mockSeq += 1
  return `${prefix}-${Date.now()}-${mockSeq}`
}

export function generateMockResults(input: GenerateMockInput): GeneratedItem[] {
  const templates = pickTemplates(input)
  const product = getProductById(input.productId)
  const productName = product ? product.name : (input.topic.trim() || "Custom topic")
  const now = new Date().toISOString()
  const count = Math.max(1, Math.min(5, input.count))
  return templates.slice(0, count).map((template) => ({
    id: nextId("gen"),
    mode: input.mode,
    productName,
    productId: input.productId,
    angle: input.angle,
    language: input.language,
    tone: input.tone,
    title: template.title,
    body: template.body(buildContext(input)),
    createdAt: now,
  }))
}

export type CreativeSize = "1:1" | "9:16" | "1.91:1"

export type AdDoctorSampleRow = {
  id: string
  campaignName: string
  creativeTitle: string
  status: "scale" | "watch" | "pause"
  spendBdt: number
  clicks: number
  orders: number
  delivered: number
  realCpaBdt: number
  reason: string
}

export type AdDoctorSampleSummary = {
  adSpendBdt: number
  deliveredOrders: number
  avgRealCpaBdt: number
  scaleCandidates: number
}

export const AD_DOCTOR_SAMPLE_ROWS: AdDoctorSampleRow[] = [
  {
    id: "ad-001",
    campaignName: "Eid Sale — Panjabi | Broad",
    creativeTitle: "Premium Cotton Panjabi — Eid Edit",
    status: "scale",
    spendBdt: 12500,
    clicks: 860,
    orders: 42,
    delivered: 38,
    realCpaBdt: 329,
    reason: "Strong delivered order rate. Increase budget gradually and keep this creative.",
  },
  {
    id: "ad-002",
    campaignName: "Earbuds Pro | Lookalike 1%",
    creativeTitle: "Wireless Earbuds Pro — Sound Upgrade",
    status: "scale",
    spendBdt: 8400,
    clicks: 640,
    orders: 28,
    delivered: 24,
    realCpaBdt: 350,
    reason: "Healthy CPA on delivered orders. Ready for a slow budget lift.",
  },
  {
    id: "ad-003",
    campaignName: "Lawn Collection | Interests",
    creativeTitle: "Soft Lawn Three-Piece — Summer Comfort",
    status: "watch",
    spendBdt: 6200,
    clicks: 910,
    orders: 19,
    delivered: 11,
    realCpaBdt: 564,
    reason: "Clicks are high but many orders are not delivered. Check the COD confirmation flow.",
  },
  {
    id: "ad-004",
    campaignName: "Honey 500g | Retargeting",
    creativeTitle: "Organic Honey 500g — Trust & Purity",
    status: "pause",
    spendBdt: 4300,
    clicks: 520,
    orders: 14,
    delivered: 7,
    realCpaBdt: 614,
    reason: "Half the orders were cancelled. Pause until delivery and targeting are reviewed.",
  },
  {
    id: "ad-005",
    campaignName: "Wallet Gift | Advantage+",
    creativeTitle: "Minimal Leather Wallet — Gift Pick",
    status: "watch",
    spendBdt: 3100,
    clicks: 410,
    orders: 12,
    delivered: 9,
    realCpaBdt: 344,
    reason: "Good CPA but low volume. Keep a small budget while testing a stronger hook.",
  },
]

export const AD_DOCTOR_SAMPLE_SUMMARY: AdDoctorSampleSummary = (() => {
  const adSpendBdt = AD_DOCTOR_SAMPLE_ROWS.reduce((total, row) => total + row.spendBdt, 0)
  const deliveredOrders = AD_DOCTOR_SAMPLE_ROWS.reduce((total, row) => total + row.delivered, 0)
  return {
    adSpendBdt,
    deliveredOrders,
    avgRealCpaBdt: deliveredOrders > 0 ? Math.round(adSpendBdt / deliveredOrders) : 0,
    scaleCandidates: AD_DOCTOR_SAMPLE_ROWS.filter((row) => row.status === "scale").length,
  }
})()

export type BrandVoiceSettings = {
  shopName: string
  voiceDescription: string
  avoidWords: string
  defaultLanguage: Language
  defaultTone: Tone
}

export type AutomationSettings = {
  prepareIdeasNightly: boolean
  notifyIdeasReady: boolean
  autoWriteTopCopies: boolean
}

export const DEFAULT_BRAND_VOICE: BrandVoiceSettings = {
  shopName: "My Shop",
  voiceDescription: "Polite, short sentences, friendly tone for COD shoppers.",
  avoidWords: "cheap, guaranteed",
  defaultLanguage: "bangla_english",
  defaultTone: "friendly",
}

export const DEFAULT_AUTOMATION_SETTINGS: AutomationSettings = {
  prepareIdeasNightly: true,
  notifyIdeasReady: true,
  autoWriteTopCopies: false,
}
