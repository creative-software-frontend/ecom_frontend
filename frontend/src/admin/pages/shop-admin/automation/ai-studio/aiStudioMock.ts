/* Optional Ad Doctor sample preview — shown only when explicitly requested. */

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
