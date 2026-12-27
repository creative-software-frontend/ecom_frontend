export type CallCenterSection =
  | "ai-auto-call"
  | "human-call"
  | "live-ai"
  | "number-setup"
  | "call-history"

export type CallDateRange = "today" | "7d" | "30d" | "all"

export type IvrStepConfig = {
  id: string
  stepNumber: number
  label: string
  description: string
  mode: "tts" | "audio"
  text: string
  audioFileName: string | null
}

export type AiAutoCallSettings = {
  enabled: boolean
  autoCallOnOrder: boolean
  lastResortNumber: string
  retryAttempts: number
  retryGapMinutes: number
  maxConcurrency: number
  ivrAutoCreateOrder: boolean
  steps: IvrStepConfig[]
}

export type CallDashboardDailyPoint = {
  label: string
  calls: number
  confirmed: number
}

export type CallDashboardHourlyPoint = {
  hour: string
  calls: number
}

export type CallDashboardSnapshot = {
  totalCalls: number
  costBdt: number
  confirmed: number
  cancelled: number
  noAnswer: number
  forwarded: number
  failed: number
  avgDurationSec: number
  peakHourLabel: string
  dailyTrend: CallDashboardDailyPoint[]
  hourly: CallDashboardHourlyPoint[]
}

export type NumberSetupSettings = {
  mode: "default" | "sip"
  defaultNumber: string
  sipHost: string
  sipPort: string
  sipUsername: string
  sipCallerId: string
}

export type CallHistoryRow = {
  id: string
  orderNumber: string
  customerName: string
  phone: string
  type: "ai_auto" | "human" | "live_ai"
  direction: "outgoing" | "incoming"
  durationSec: number
  status:
    | "confirmed"
    | "cancelled"
    | "no_answer"
    | "forwarded"
    | "failed"
    | "answered"
    | "missed"
  costBdt: number
  createdAt: string
}

export const CALL_CENTER_SECTIONS: { id: CallCenterSection; label: string }[] = [
  { id: "ai-auto-call", label: "AI Auto Call" },
  { id: "human-call", label: "Human Call" },
  { id: "live-ai", label: "Live AI" },
  { id: "number-setup", label: "Number Setup" },
  { id: "call-history", label: "Call History" },
]

export const DEFAULT_AI_AUTO_CALL_SETTINGS: AiAutoCallSettings = {
  enabled: true,
  autoCallOnOrder: true,
  lastResortNumber: "01700000000",
  retryAttempts: 3,
  retryGapMinutes: 15,
  maxConcurrency: 5,
  ivrAutoCreateOrder: false,
  steps: [
    {
      id: "greeting",
      stepNumber: 1,
      label: "Greeting",
      description: "Plays when the call connects and introduces the order.",
      mode: "tts",
      text: "Assalamu Alaikum, {name}. This is {store_name}. You placed an order of {amount} taka. Please listen carefully.",
      audioFileName: null,
    },
    {
      id: "confirmation",
      stepNumber: 2,
      label: "Confirmation (key 1)",
      description: "Plays when the customer presses 1 to confirm the order.",
      mode: "tts",
      text: "Thank you. Your order has been confirmed. Our team will contact you soon. Press 1 again if needed.",
      audioFileName: null,
    },
    {
      id: "cancellation",
      stepNumber: 3,
      label: "Cancellation (key 2)",
      description: "Plays when the customer presses 2 to cancel the order.",
      mode: "tts",
      text: "Your order cancellation request has been received. If this was a mistake, please contact our support team.",
      audioFileName: null,
    },
    {
      id: "transfer",
      stepNumber: 4,
      label: "Transfer (key 3)",
      description: "Plays before forwarding the call to a human moderator.",
      mode: "tts",
      text: "Please hold. We are connecting you to a moderator now.",
      audioFileName: null,
    },
    {
      id: "unavailable",
      stepNumber: 5,
      label: "Unavailable (no answer)",
      description: "Used when the customer does not answer the call.",
      mode: "tts",
      text: "We could not reach you right now. We will try again shortly regarding your {store_name} order.",
      audioFileName: null,
    },
    {
      id: "no-input",
      stepNumber: 6,
      label: "No Input",
      description: "Plays when the customer does not press any key.",
      mode: "tts",
      text: "We did not receive any input. Press 1 to confirm, 2 to cancel, or 3 to talk to a moderator.",
      audioFileName: null,
    },
  ],
}

export const DEFAULT_NUMBER_SETUP: NumberSetupSettings = {
  mode: "default",
  defaultNumber: "09639162654",
  sipHost: "",
  sipPort: "5060",
  sipUsername: "",
  sipCallerId: "",
}

const DAILY_7D: CallDashboardDailyPoint[] = [
  { label: "Sat", calls: 42, confirmed: 28 },
  { label: "Sun", calls: 55, confirmed: 36 },
  { label: "Mon", calls: 61, confirmed: 40 },
  { label: "Tue", calls: 48, confirmed: 31 },
  { label: "Wed", calls: 70, confirmed: 49 },
  { label: "Thu", calls: 63, confirmed: 44 },
  { label: "Fri", calls: 38, confirmed: 24 },
]

const DAILY_30D: CallDashboardDailyPoint[] = [
  { label: "W1", calls: 210, confirmed: 138 },
  { label: "W2", calls: 265, confirmed: 181 },
  { label: "W3", calls: 244, confirmed: 160 },
  { label: "W4", calls: 298, confirmed: 205 },
]

const HOURLY_BASE: CallDashboardHourlyPoint[] = [
  { hour: "10 AM", calls: 8 },
  { hour: "12 PM", calls: 14 },
  { hour: "2 PM", calls: 22 },
  { hour: "4 PM", calls: 18 },
  { hour: "6 PM", calls: 25 },
  { hour: "8 PM", calls: 16 },
  { hour: "10 PM", calls: 9 },
]

export const CALL_DASHBOARD_SNAPSHOTS: Record<CallDateRange, CallDashboardSnapshot> = {
  today: {
    totalCalls: 38,
    costBdt: 57,
    confirmed: 24,
    cancelled: 4,
    noAnswer: 6,
    forwarded: 2,
    failed: 2,
    avgDurationSec: 46,
    peakHourLabel: "6:00 PM - 7:00 PM",
    dailyTrend: [{ label: "Today", calls: 38, confirmed: 24 }],
    hourly: HOURLY_BASE.map((point, index) => ({
      ...point,
      calls: [3, 5, 7, 6, 8, 6, 3][index] ?? point.calls,
    })),
  },
  "7d": {
    totalCalls: 377,
    costBdt: 566,
    confirmed: 252,
    cancelled: 39,
    noAnswer: 51,
    forwarded: 18,
    failed: 17,
    avgDurationSec: 52,
    peakHourLabel: "6:00 PM - 7:00 PM",
    dailyTrend: DAILY_7D,
    hourly: HOURLY_BASE,
  },
  "30d": {
    totalCalls: 1612,
    costBdt: 2418,
    confirmed: 1084,
    cancelled: 172,
    noAnswer: 214,
    forwarded: 79,
    failed: 63,
    avgDurationSec: 49,
    peakHourLabel: "4:00 PM - 6:00 PM",
    dailyTrend: DAILY_30D,
    hourly: HOURLY_BASE.map((point, index) => ({
      ...point,
      calls: [32, 54, 88, 74, 96, 61, 35][index] ?? point.calls,
    })),
  },
  all: {
    totalCalls: 4826,
    costBdt: 7239,
    confirmed: 3210,
    cancelled: 512,
    noAnswer: 684,
    forwarded: 233,
    failed: 187,
    avgDurationSec: 50,
    peakHourLabel: "5:00 PM - 7:00 PM",
    dailyTrend: [
      { label: "Jan", calls: 820, confirmed: 540 },
      { label: "Feb", calls: 910, confirmed: 610 },
      { label: "Mar", calls: 1025, confirmed: 700 },
      { label: "Apr", calls: 980, confirmed: 660 },
      { label: "May", calls: 1091, confirmed: 700 },
    ],
    hourly: HOURLY_BASE.map((point, index) => ({
      ...point,
      calls: [95, 160, 255, 220, 290, 185, 102][index] ?? point.calls,
    })),
  },
}

export const CALL_HISTORY_ROWS: CallHistoryRow[] = [
  {
    id: "call-1001",
    orderNumber: "ORD-1045",
    customerName: "Rahim Uddin",
    phone: "01711000001",
    type: "ai_auto",
    direction: "outgoing",
    durationSec: 58,
    status: "confirmed",
    costBdt: 2,
    createdAt: "Today, 6:42 PM",
  },
  {
    id: "call-1002",
    orderNumber: "ORD-1044",
    customerName: "Nusrat Jahan",
    phone: "01822000002",
    type: "ai_auto",
    direction: "outgoing",
    durationSec: 41,
    status: "cancelled",
    costBdt: 1.5,
    createdAt: "Today, 6:18 PM",
  },
  {
    id: "call-1003",
    orderNumber: "ORD-1043",
    customerName: "Mahmud Hasan",
    phone: "01933000003",
    type: "human",
    direction: "outgoing",
    durationSec: 126,
    status: "answered",
    costBdt: 3,
    createdAt: "Today, 5:55 PM",
  },
  {
    id: "call-1004",
    orderNumber: "ORD-1042",
    customerName: "Sharmin Akter",
    phone: "01644000004",
    type: "ai_auto",
    direction: "outgoing",
    durationSec: 0,
    status: "no_answer",
    costBdt: 0.5,
    createdAt: "Today, 5:21 PM",
  },
  {
    id: "call-1005",
    orderNumber: "ORD-1041",
    customerName: "Imran Hossain",
    phone: "01555000005",
    type: "ai_auto",
    direction: "outgoing",
    durationSec: 73,
    status: "forwarded",
    costBdt: 2.5,
    createdAt: "Today, 4:48 PM",
  },
  {
    id: "call-1006",
    orderNumber: "ORD-1040",
    customerName: "Farzana Begum",
    phone: "01766000006",
    type: "live_ai",
    direction: "incoming",
    durationSec: 95,
    status: "answered",
    costBdt: 2.8,
    createdAt: "Today, 4:12 PM",
  },
  {
    id: "call-1007",
    orderNumber: "ORD-1039",
    customerName: "Sabbir Ahmed",
    phone: "01377000007",
    type: "human",
    direction: "outgoing",
    durationSec: 0,
    status: "missed",
    costBdt: 0,
    createdAt: "Yesterday, 8:09 PM",
  },
  {
    id: "call-1008",
    orderNumber: "ORD-1038",
    customerName: "Ayesha Siddika",
    phone: "01488000008",
    type: "ai_auto",
    direction: "outgoing",
    durationSec: 34,
    status: "failed",
    costBdt: 0.5,
    createdAt: "Yesterday, 7:33 PM",
  },
]

export type HumanCallQueue = "new" | "callback" | "retry" | "done"

export type HumanCallTask = {
  id: string
  orderNumber: string
  customerName: string
  phone: string
  codAmountBdt: number
  itemsSummary: string
  address: string
  queue: HumanCallQueue
  note: string
  lastOutcome?: string
  assigneeId: number | null
}

export type HumanCallSettings = {
  enabled: boolean
  recordingEnabled: boolean
  aiFailToHuman: boolean
  selectedMemberIds: number[]
  ringTimeSec: number
  maxWaitSec: number
  otherNumbers: string[]
  greetingAudioName: string
  busyAudioName: string
  noAnswerAudioName: string
}

export type HumanTeamMember = {
  id: number
  name: string
  role: string
  phone: string
  status: "online" | "offline"
  handledToday: number
}

export type LiveAiSettings = {
  enabled: boolean
  adminUnlocked: boolean
  maxDiscountPct: number
  extraNotes: string
}

export type LiveAiCallRow = {
  id: string
  orderNumber: string
  customerName: string
  durationSec: number
  outcome: "completed" | "active" | "failed"
  discountOfferedPct: number
  summary: string
  costBdt: number
  createdAt: string
}

export const HUMAN_TEAM_MEMBERS: HumanTeamMember[] = [
  { id: 1, name: "Sadia Rahman", role: "Senior Agent", phone: "01710001001", status: "online", handledToday: 18 },
  { id: 2, name: "Tanvir Alam", role: "Call Agent", phone: "01820002002", status: "online", handledToday: 14 },
  { id: 3, name: "Mitu Akter", role: "Call Agent", phone: "01930003003", status: "offline", handledToday: 9 },
  { id: 4, name: "Arif Hossain", role: "Team Lead", phone: "01640004004", status: "online", handledToday: 11 },
]

export const DEFAULT_HUMAN_CALL_SETTINGS: HumanCallSettings = {
  enabled: true,
  recordingEnabled: true,
  aiFailToHuman: true,
  selectedMemberIds: [1, 2, 4],
  ringTimeSec: 20,
  maxWaitSec: 60,
  otherNumbers: ["01755550001"],
  greetingAudioName: "",
  busyAudioName: "",
  noAnswerAudioName: "",
}

export const SAMPLE_HUMAN_CALL_TASKS: HumanCallTask[] = [
  {
    id: "ht-1",
    orderNumber: "ORD-1051",
    customerName: "Karim Miah",
    phone: "01712001001",
    codAmountBdt: 1850,
    itemsSummary: "Premium Honey 1kg x1, Black Seed Oil 250ml x1",
    address: "House 12, Road 5, Mirpur 10, Dhaka",
    queue: "new",
    note: "",
    lastOutcome: "AI call no answer",
    assigneeId: 1,
  },
  {
    id: "ht-2",
    orderNumber: "ORD-1050",
    customerName: "Shila Begum",
    phone: "01823002002",
    codAmountBdt: 920,
    itemsSummary: "Organic Dates 500g x2",
    address: "Flat B3, Block C, Bashundhara R/A, Dhaka",
    queue: "callback",
    note: "Customer asked to call after 7:30 PM.",
    lastOutcome: "Requested callback",
    assigneeId: 2,
  },
  {
    id: "ht-3",
    orderNumber: "ORD-1049",
    customerName: "Rafiul Islam",
    phone: "01934003003",
    codAmountBdt: 2450,
    itemsSummary: "Gift Combo Pack x1",
    address: "Station Road, Kotwali, Cumilla",
    queue: "retry",
    note: "Line was busy on first attempt.",
    lastOutcome: "Busy",
    assigneeId: 1,
  },
  {
    id: "ht-4",
    orderNumber: "ORD-1048",
    customerName: "Nasima Khatun",
    phone: "01645004004",
    codAmountBdt: 1350,
    itemsSummary: "Herbal Tea 200g x3",
    address: "Uposhohor Block A, Sylhet",
    queue: "done",
    note: "Order confirmed by phone.",
    lastOutcome: "Confirmed",
    assigneeId: 4,
  },
  {
    id: "ht-5",
    orderNumber: "ORD-1047",
    customerName: "Biplob Das",
    phone: "01556005005",
    codAmountBdt: 760,
    itemsSummary: "Face Wash 100ml x2",
    address: "Kazir Dewri, Chattogram",
    queue: "new",
    note: "",
    lastOutcome: "AI call failed",
    assigneeId: null,
  },
]

export const DEFAULT_LIVE_AI_SETTINGS: LiveAiSettings = {
  enabled: false,
  adminUnlocked: false,
  maxDiscountPct: 0,
  extraNotes: "",
}

export const SAMPLE_LIVE_AI_CALLS: LiveAiCallRow[] = [
  {
    id: "la-1",
    orderNumber: "ORD-1046",
    customerName: "Mina Akter",
    durationSec: 142,
    outcome: "completed",
    discountOfferedPct: 0,
    summary: "AI confirmed delivery address and COD amount. Customer agreed to receive tomorrow.",
    costBdt: 4.2,
    createdAt: "Today, 3:40 PM",
  },
  {
    id: "la-2",
    orderNumber: "ORD-1043",
    customerName: "Mahmud Hasan",
    durationSec: 86,
    outcome: "completed",
    discountOfferedPct: 5,
    summary: "Customer hesitated about price. AI offered 5% discount within cap and customer accepted.",
    costBdt: 2.8,
    createdAt: "Today, 2:15 PM",
  },
  {
    id: "la-3",
    orderNumber: "ORD-1041",
    customerName: "Imran Hossain",
    durationSec: 35,
    outcome: "failed",
    discountOfferedPct: 0,
    summary: "Call dropped before confirmation. No discount offered.",
    costBdt: 0.9,
    createdAt: "Today, 1:05 PM",
  },
]

export function formatDuration(seconds: number): string {
  if (seconds <= 0) return "0s"
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  if (mins === 0) return `${secs}s`
  return `${mins}m ${secs}s`
}

export function formatBdtAmount(amount: number): string {
  return `৳${amount.toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}
