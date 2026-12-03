import { useEffect, useRef, useState } from "react"
import {
  Check,
  CircleAlert,
  Copy,
  History,
  Info,
  ShieldCheck,
} from "lucide-react"

export type PaymentMethod = "bkash" | "nagad" | "qr"

type PaymentCardProps = {
  method: PaymentMethod
  onMethodChange: (method: PaymentMethod) => void
  onHistoryClick?: () => void
}

const MERCHANT_NUMBER = "018988-79001"

const PAYMENT_STEPS: Record<Exclude<PaymentMethod, "qr">, string[]> = {
  bkash: [
    "আপনার ফোনে bKash অ্যাপটি ওপেন করুন অথবা *247# ডায়াল করুন।",
    "এরপর 'Payment' অপশনে যান।",
    `মার্চেন্ট নম্বর: ${MERCHANT_NUMBER}`,
    "যত টাকা রিচার্জ করতে চান (যেমন: ৫০০, ১০০০ বা ১৫০০ টাকা), পরিমাণটি টাইপ করুন।",
    "আপনার গোপন পিন (PIN) নম্বরটি দিয়ে লেনদেনটি সফলভাবে সম্পন্ন করুন।",
  ],
  nagad: [
    "আপনার ফোনে Nagad অ্যাপটি ওপেন করুন অথবা *167# ডায়াল করুন।",
    "এরপর 'Send Money' বা 'Payment' অপশনে যান।",
    `মার্চেন্ট নম্বর: ${MERCHANT_NUMBER}`,
    "রিচার্জের পরিমাণ টাইপ করুন (যেমন: ৫০০, ১০০০ বা ২০০০ টাকা)।",
    "আপনার Nagad PIN দিয়ে লেনদেনটি নিশ্চিত করুন।",
  ],
}

const QR_STEPS = [
  "QR পেমেন্ট কার্ডে Bangla QR কোডটি খুলুন।",
  "আপনার মোবাইল ব্যাংকিং অ্যাপ থেকে QR স্ক্যান করুন।",
  "যত টাকা রিচার্জ করতে চান, পরিমাণটি লিখে পেমেন্ট করুন।",
  "লেনদেন সফল হলে প্রমাণ হিসেবে TrxID এবং স্ক্রিনশট সংরক্ষণ করুন।",
]

export function PaymentCard({
  method,
  onMethodChange,
  onHistoryClick,
}: PaymentCardProps) {
  const [copyStatus, setCopyStatus] = useState<"idle" | "success" | "error">(
    "idle"
  )
  const copyFeedbackTimeout = useRef<number | null>(null)
  const steps = method === "qr" ? QR_STEPS : PAYMENT_STEPS[method]

  useEffect(
    () => () => {
      if (copyFeedbackTimeout.current !== null) {
        window.clearTimeout(copyFeedbackTimeout.current)
      }
    },
    []
  )

  async function handleCopyMerchantNumber() {
    if (copyFeedbackTimeout.current !== null) {
      window.clearTimeout(copyFeedbackTimeout.current)
    }

    try {
      await navigator.clipboard.writeText(MERCHANT_NUMBER)
      setCopyStatus("success")
    } catch {
      setCopyStatus("error")
    }

    copyFeedbackTimeout.current = window.setTimeout(
      () => setCopyStatus("idle"),
      1500
    )
  }

  return (
    <div className="flex h-full flex-col rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <Info className="size-5 shrink-0 text-(--text-muted)" />
          <h2 className="text-sm font-semibold text-(--text-primary)">
            কীভাবে পেমেন্ট করবেন?{" "}
            <span className="text-xs font-normal text-(--text-muted)">
              (Payment Instructions)
            </span>
          </h2>
        </div>
        {onHistoryClick && (
          <button
            type="button"
            onClick={onHistoryClick}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:border-(--primary) hover:text-(--primary)"
          >
            <History className="size-4" />
            Recharge History
          </button>
        )}
      </div>

      <div
        className="mb-4 grid grid-cols-3 gap-2"
        role="radiogroup"
        aria-label="পেমেন্ট মেথড"
      >
        {(
          [
            ["qr", "Bangla QR"],
            ["bkash", "bKash"],
            ["nagad", "Nagad"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={method === value}
            onClick={() => onMethodChange(value)}
            className={`h-9 rounded-md border text-xs font-semibold transition-colors ${
              method === value
                ? "border-(--primary) bg-(--primary-soft) text-(--primary)"
                : "border-(--border-light) text-(--text-muted) hover:bg-(--bg-app)"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {steps.map((step, i) => (
          <div key={i} className="flex items-start gap-3">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-(--primary) text-xs font-bold text-white">
              {i + 1}
            </span>
            <p className="mt-0.5 flex-1 text-sm text-(--text-primary)">
              {step}
            </p>
            {method !== "qr" && i === 2 && (
              <>
                <button
                  type="button"
                  onClick={() => void handleCopyMerchantNumber()}
                  className="flex min-h-6 items-center gap-1 rounded border border-(--border-light) px-2 py-0.5 text-xs text-(--text-muted) hover:bg-(--bg-app)"
                >
                  {copyStatus === "success" ? (
                    <>
                      <Check
                        aria-hidden="true"
                        className="size-3 text-(--status-delivered-text)"
                      />
                      <span className="text-(--status-delivered-text)">
                        কপি হয়েছে
                      </span>
                    </>
                  ) : copyStatus === "error" ? (
                    <>
                      <CircleAlert
                        aria-hidden="true"
                        className="size-3 text-(--status-cancelled-text)"
                      />
                      <span className="text-(--status-cancelled-text)">
                        কপি করা যায়নি
                      </span>
                    </>
                  ) : (
                    <>
                      <Copy aria-hidden="true" className="size-3" />
                      কপি করুন
                    </>
                  )}
                </button>
                <span className="sr-only" role="status">
                  {copyStatus === "success"
                    ? "কপি হয়েছে"
                    : copyStatus === "error"
                      ? "কপি করা যায়নি"
                      : ""}
                </span>
              </>
            )}
          </div>
        ))}
      </div>

      <div className="mt-4 flex items-start gap-2 rounded-md border border-(--status-delivered-bg) bg-(--status-delivered-bg)/50 p-3 text-(--status-delivered-text)">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" />
        <div>
          <p className="text-xs font-semibold">
            পেমেন্ট পরবর্তী পদক্ষেপ (Important Next Step):
          </p>
          <p className="mt-0.5 text-[11px] leading-relaxed">
            পেমেন্ট সফল হওয়ার পর পেমেন্টের স্ক্রিনশট এখানে আপলোড করুন এবং পাশের
            রিচার্জ ফর্মে TrxID ও পরিমাণ দিয়ে সাবমিট করুন। অ্যাডমিন আপনার পেমেন্ট
            যাচাই করে অনুমোদন দিলে ব্যালেন্স স্বয়ংক্রিয়ভাবে যোগ হবে।
          </p>
        </div>
      </div>
    </div>
  )
}
