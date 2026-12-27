import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { motion } from "framer-motion"
import type { Product, ProductTheme } from "@/types/product"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { formatBdt } from "@/lib/formatPrice"
import { trackPurchase } from "@/lib/tracking"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import {
  BadgeCheck,
  CheckCircle2,
  MapPin,
  Minus,
  Phone,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Tag,
  TriangleAlert,
  X,
} from "lucide-react"
import { Button } from "../ui/button"
import {
  DELIVERY_AREAS,
  StorefrontApiError,
  isAbortError,
  placePublicOrder,
  validatePublicCoupon,
  type PublicCouponResult,
  type PublicDelivery,
  type PublicMarketing,
  type PublicOrder,
} from "@/lib/storefrontApi"

const orderSchema = z.object({
  customerName: z
    .string()
    .trim()
    .min(1, "নাম আবশ্যক")
    .max(120, "নাম ১২০ অক্ষরের বেশি হতে পারবে না"),
  customerPhone: z
    .string()
    .trim()
    .regex(/^01[3-9]\d{8}$/, "বৈধ মোবাইল নম্বর দিন (01XXXXXXXXX)"),
  customerAddress: z
    .string()
    .trim()
    .min(5, "সম্পূর্ণ ঠিকানা দিন (কমপক্ষে ৫ অক্ষর)")
    .max(500, "ঠিকানা ৫০০ অক্ষরের বেশি হতে পারবে না"),
  deliveryArea: z.enum(DELIVERY_AREAS),
  quantity: z.number().int().min(1).max(100),
  notes: z
    .string()
    .trim()
    .max(500, "অতিরিক্ত তথ্য ৫০০ অক্ষরের বেশি হতে পারবে না")
    .optional(),
})

type OrderFormValues = z.infer<typeof orderSchema>

type AppliedCoupon = Pick<
  PublicCouponResult,
  "code" | "discountAmount" | "subtotal"
>

type OrderFormProps = {
  product: Product
  theme?: ProductTheme
  styles?: {
    sectionBg?: string
    [key: string]: string | undefined
  }
  title?: string
  subtitle?: string
  /** Live DB values. When absent, the static landing-page data is used. */
  productId?: number | null
  unitPrice?: number
  inStock?: boolean
  isFreeShipping?: boolean
  maxOrderQty?: number | null
  delivery?: PublicDelivery
  marketing?: PublicMarketing
  orderNote?: string
  landingPageId?: number | null
  ctaLabel?: string
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim()
    ? error.message
    : fallback
}

const OrderForm = (props: OrderFormProps) => {
  const formId = useId()
  const isLightTheme = props.theme?.appearance === "light"
  const accentBg = props.theme?.primaryBgColor ?? "bg-[#d4af37]"
  const accentText = props.theme?.primaryTextColor ?? "text-[#d4af37]"
  const fieldLabelClass = isLightTheme ? "text-[#292929]" : "text-white/85"
  const maxQty = Math.max(
    1,
    Math.min(100, props.maxOrderQty ?? 100)
  )

  const [couponInput, setCouponInput] = useState("")
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(null)
  const [couponError, setCouponError] = useState<string | null>(null)
  const [couponBusy, setCouponBusy] = useState(false)
  const [unavailableNotice, setUnavailableNotice] = useState<string | null>(
    null
  )
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [placedOrder, setPlacedOrder] = useState<PublicOrder | null>(null)
  const couponRequestId = useRef(0)

  const {
    control,
    register,
    handleSubmit,
    setValue,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<OrderFormValues>({
    resolver: zodResolver(orderSchema),
    mode: "onBlur",
    reValidateMode: "onChange",
    defaultValues: {
      customerName: "",
      customerPhone: "",
      customerAddress: "",
      deliveryArea: "Inside Dhaka",
      quantity: 1,
      notes: "",
    },
  })

  const quantity = useWatch({ control, name: "quantity" }) ?? 1
  const deliveryArea =
    useWatch({ control, name: "deliveryArea" }) ?? "Inside Dhaka"
  const effectiveUnitPrice = props.unitPrice ?? props.product.price.current
  const subtotal = effectiveUnitPrice * quantity
  const zoneFee = props.delivery
    ? deliveryArea === "Inside Dhaka"
      ? props.delivery.insideDhakaFee
      : deliveryArea === "Sub-Dhaka"
        ? props.delivery.subDhakaFee
        : props.delivery.outsideDhakaFee
    : deliveryArea === "Inside Dhaka"
      ? 70
      : 120
  const freeDeliveryAbove = props.delivery?.freeDeliveryAbove ?? 0
  const deliveryCharge =
    props.isFreeShipping || (freeDeliveryAbove > 0 && subtotal >= freeDeliveryAbove)
      ? 0
      : Math.max(0, zoneFee)
  const discountAmount = appliedCoupon?.discountAmount ?? 0
  const total = Math.max(0, subtotal + deliveryCharge - discountAmount)
  const isUnavailable = !props.productId || props.inStock === false

  // Re-check an applied coupon whenever the cart it was evaluated against
  // changes, so a stale discount can never be displayed or submitted.
  useEffect(() => {
    if (!appliedCoupon || placedOrder) return
    if (!props.productId) {
      setAppliedCoupon(null)
      setCouponError("অর্ডারের জন্য পণ্যটি উপলব্ধ নেই।")
      return
    }

    const controller = new AbortController()
    const requestId = ++couponRequestId.current
    setCouponBusy(true)
    validatePublicCoupon({
      couponCode: appliedCoupon.code,
      items: [{ productId: props.productId, quantity }],
    })
      .then((result) => {
        if (controller.signal.aborted || requestId !== couponRequestId.current) {
          return
        }
        setAppliedCoupon({
          code: result.code,
          discountAmount: result.discountAmount,
          subtotal: result.subtotal,
        })
        setCouponError(null)
      })
      .catch((error: unknown) => {
        if (
          isAbortError(error) ||
          controller.signal.aborted ||
          requestId !== couponRequestId.current
        ) {
          return
        }
        setAppliedCoupon(null)
        setCouponError(
          `${getErrorMessage(error, "কুপনটি যাচাই করা যায়নি।")} কুপনটি আর প্রযোজ্য নেই।`
        )
      })
      .finally(() => {
        if (!controller.signal.aborted && requestId === couponRequestId.current) {
          setCouponBusy(false)
        }
      })

    return () => controller.abort()
  }, [appliedCoupon?.code, props.productId, quantity, placedOrder])

  const applyCoupon = async () => {
    setCouponError(null)
    const code = couponInput.trim().toUpperCase()
    if (!code) {
      setCouponError("কুপন কোড লিখুন।")
      return
    }
    if (!props.productId) {
      setCouponError("অর্ডারের জন্য পণ্যটি উপলব্ধ নেই।")
      return
    }

    const requestId = ++couponRequestId.current
    setCouponBusy(true)
    try {
      const result = await validatePublicCoupon({
        couponCode: code,
        items: [{ productId: props.productId, quantity }],
      })
      if (requestId !== couponRequestId.current) return
      setAppliedCoupon({
        code: result.code,
        discountAmount: result.discountAmount,
        subtotal: result.subtotal,
      })
    } catch (error) {
      if (requestId === couponRequestId.current) {
        setAppliedCoupon(null)
        setCouponError(getErrorMessage(error, "কুপনটি যাচাই করা যায়নি।"))
      }
    } finally {
      if (requestId === couponRequestId.current) setCouponBusy(false)
    }
  }

  const removeCoupon = () => {
    couponRequestId.current += 1
    setAppliedCoupon(null)
    setCouponInput("")
    setCouponError(null)
    setCouponBusy(false)
  }

  const handleCouponKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      event.preventDefault()
      void applyCoupon()
    }
  }

  const submitOrder = async (values: OrderFormValues) => {
    setSubmitError(null)
    setUnavailableNotice(null)
    if (!props.productId || props.inStock === false) {
      setUnavailableNotice("অর্ডার এখন নেওয়া যাচ্ছে না")
      return
    }
    const productId = props.productId

    try {
      const order = await placePublicOrder({
        customerName: values.customerName.trim(),
        customerPhone: values.customerPhone.trim(),
        customerAddress: values.customerAddress.trim(),
        notes: values.notes?.trim() ? values.notes.trim() : null,
        deliveryArea: values.deliveryArea,
        items: [{ productId, quantity: values.quantity }],
        couponCode: appliedCoupon?.code ?? null,
        ...(props.landingPageId ? { landingPageId: props.landingPageId } : {}),
      })
      try {
        trackPurchase(props.marketing, {
          orderNumber: order.orderNumber,
          value: order.total,
          items: [
            {
              productId,
              quantity: values.quantity,
              price: effectiveUnitPrice,
              name: props.product.name,
            },
          ],
        })
      } catch {
        // Analytics must never block the order confirmation.
      }
      setPlacedOrder(order)
    } catch (error) {
      if (error instanceof StorefrontApiError && error.fieldErrors) {
        let mapped = false
        for (const [field, message] of Object.entries(error.fieldErrors)) {
          switch (field) {
            case "customerName":
            case "customerPhone":
            case "customerAddress":
            case "deliveryArea":
            case "notes":
              setError(field, { type: "server", message })
              mapped = true
              break
            case "items":
              setError("quantity", { type: "server", message })
              mapped = true
              break
            case "couponCode":
              setCouponError(message)
              mapped = true
              break
            default:
              setSubmitError(message)
          }
        }
        if (!mapped) {
          setSubmitError(getErrorMessage(error, "অর্ডার করা যায়নি।"))
        }
        return
      }
      if (error instanceof StorefrontApiError && error.status === 429) {
        setSubmitError(
          `এই নম্বরে সম্প্রতি একটি অর্ডার দেওয়া হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন। ${error.message}`
        )
        return
      }
      setSubmitError(getErrorMessage(error, "অর্ডার করা যায়নি। আবার চেষ্টা করুন।"))
    }
  }

  const startAnotherOrder = () => {
    couponRequestId.current += 1
    setPlacedOrder(null)
    setCouponInput("")
    setAppliedCoupon(null)
    setCouponError(null)
    setCouponBusy(false)
    setSubmitError(null)
    setUnavailableNotice(null)
    reset({
      customerName: "",
      customerPhone: "",
      customerAddress: "",
      deliveryArea: "Inside Dhaka",
      quantity: 1,
      notes: "",
    })
  }

  const trustBadges = [
    { icon: <ShieldCheck size={20} />, label: "SECURED" },
    { icon: <BadgeCheck size={20} />, label: "ORIGINAL" },
    { icon: <MapPin size={20} />, label: "CASH ON DELIVERY" },
    { icon: <Phone size={20} />, label: "24/7 SUPPORT" },
  ]

  if (placedOrder) {
    return (
      <section
        id="order"
        className={`scroll-mt-6 px-4 py-12 sm:py-16 md:py-20 ${isLightTheme ? "text-[#171717]" : "text-white"} ${props.styles?.sectionBg}`}
      >
        <div
          className={`mx-auto max-w-2xl rounded-4xl border-4 p-6 shadow-2xl sm:border-8 sm:p-8 ${isLightTheme ? "border-white bg-white shadow-gray-900/10" : `${props.styles?.formBorderColor} ${props.styles?.formBg} shadow-black/20`}`}
          role="status"
          aria-live="polite"
        >
          <div className="text-center">
            <span
              className={`mx-auto mb-4 flex size-18 items-center justify-center rounded-2xl ${props.theme?.badgeBgColor} ${accentText}`}
            >
              <CheckCircle2 size={36} />
            </span>
            <h2 className="text-3xl font-black sm:text-4xl/tight">
              অর্ডার নিশ্চিত হয়েছে
            </h2>
            <p
              className={`mt-3 text-base ${isLightTheme ? "text-gray-600" : "text-white/65"}`}
            >
              আমাদের প্রতিনিধি শীঘ্রই আপনার সাথে যোগাযোগ করবেন।
            </p>
          </div>
          <dl
            className={`mt-8 grid gap-3 rounded-2xl border-2 p-5 ${props.styles?.formBorderColor} ${isLightTheme ? "bg-gray-50" : "bg-white/5"}`}
          >
            <div className="flex justify-between gap-4">
              <dt>অর্ডার নম্বর</dt>
              <dd className="font-bold">{placedOrder.orderNumber}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>নাম</dt>
              <dd className="text-right font-semibold">{placedOrder.customerName}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>মোবাইল</dt>
              <dd className="font-semibold">{placedOrder.customerPhone}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>ডেলিভারি এলাকা</dt>
              <dd className="text-right font-semibold">{placedOrder.deliveryArea}</dd>
            </div>
            <div className="flex justify-between gap-4 border-t pt-3 text-xl font-bold">
              <dt>মোট প্রদেয়</dt>
              <dd className={accentText}>{formatBdt(placedOrder.total)}</dd>
            </div>
          </dl>
          <Button
            type="button"
            variant="link"
            onClick={startAnotherOrder}
            className={`mt-8 h-14 w-full rounded-2xl text-lg font-bold hover:no-underline ${accentBg} ${isLightTheme ? "text-white" : props.theme?.textColor ?? "text-slate-950"}`}
          >
            আরেকটি অর্ডার দিন
          </Button>
        </div>
      </section>
    )
  }

  return (
    <section
      id="order"
      className={`scroll-mt-6 px-4 py-12 sm:py-16 md:py-20 ${isLightTheme ? "text-[#171717]" : "text-white"} ${props.styles?.sectionBg}`}
    >
      <div
        className={`mx-auto max-w-full rounded-4xl border-4 p-4 shadow-2xl sm:max-w-2xl sm:border-8 sm:p-6 md:p-8 ${isLightTheme ? "border-white bg-white shadow-gray-900/10" : `${props.styles?.formBorderColor} ${props.styles?.formBg} shadow-black/20`}`}
      >
        <div className="mb-8 text-center">
          <div
            className={`mx-auto mb-4 flex size-18 items-center justify-center rounded-2xl ${props.theme?.badgeBgColor} ${accentText}`}
          >
            <ShieldCheck size={35} />
          </div>
          <h2 className="text-3xl font-black sm:text-4xl/tight">
            {props.title ?? `আজই আপনার ${props.product.brand_name} অর্ডার করুন`}
          </h2>
          <p
            className={`mt-4 text-lg sm:text-base ${isLightTheme ? "text-gray-600" : "text-white/65"}`}
          >
            {props.subtitle ??
              "নিচের ফর্মটি সঠিক তথ্য দিয়ে পূরণ করুন, আমরা দ্রুত আপনার সাথে যোগাযোগ করব।"}
          </p>
        </div>

        {props.orderNote?.trim() ? (
          <p
            role="note"
            className={`mb-6 rounded-2xl border-2 px-4 py-3 text-sm font-semibold ${props.styles?.formBorderColor} ${accentText}`}
          >
            {props.orderNote.trim()}
          </p>
        ) : null}

        <form
          noValidate
          aria-labelledby={`${formId}-heading`}
          onSubmit={handleSubmit(submitOrder)}
        >
          <h3 id={`${formId}-heading`} className="sr-only">
            অর্ডার ফর্ম
          </h3>
          <div
            className={`${props.styles?.formBorderColor} mb-6 rounded-2xl border-2 ${isLightTheme ? "bg-gray-50" : "bg-white/5!"}`}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="text-lg font-black">পণ্যের মূল্য:</span>
              <strong className={`text-2xl font-bold ${accentText}`}>
                {formatBdt(effectiveUnitPrice)}
              </strong>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="flex items-center gap-2 text-sm text-[#10B981]">
                <ShieldCheck size={16} /> পেমেন্ট পদ্ধতি
              </span>
              <strong className="text-sm font-semibold text-[#10B981]">
                ক্যাশ অন ডেলিভারি
              </strong>
            </div>
          </div>

          <div className="space-y-5">
            <FieldGroup className="gap-5">
              <FieldGroup className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel
                    htmlFor={`${formId}-name`}
                    className={fieldLabelClass}
                  >
                    আপনার নাম <span aria-hidden="true">*</span>
                  </FieldLabel>
                  <Input
                    id={`${formId}-name`}
                    required
                    maxLength={120}
                    autoComplete="name"
                    placeholder="সম্পূর্ণ নাম লিখুন"
                    aria-invalid={Boolean(errors.customerName)}
                    aria-describedby={
                      errors.customerName ? `${formId}-name-error` : undefined
                    }
                    className={`mt-2 h-12 rounded-2xl ${isLightTheme ? "border-gray-300" : "border-white/15"} bg-white/90 px-5 py-6 text-black placeholder:text-muted-foreground`}
                    {...register("customerName")}
                  />
                  <FieldError id={`${formId}-name-error`}>
                    {errors.customerName?.message}
                  </FieldError>
                </Field>
                <Field>
                  <FieldLabel
                    htmlFor={`${formId}-phone`}
                    className={fieldLabelClass}
                  >
                    মোবাইল নম্বর <span aria-hidden="true">*</span>
                  </FieldLabel>
                  <Input
                    id={`${formId}-phone`}
                    type="tel"
                    required
                    inputMode="numeric"
                    pattern="01[3-9][0-9]{8}"
                    autoComplete="tel"
                    placeholder="01XXXXXXXXX"
                    aria-invalid={Boolean(errors.customerPhone)}
                    aria-describedby={
                      errors.customerPhone ? `${formId}-phone-error` : undefined
                    }
                    className={`mt-2 h-12 rounded-2xl ${isLightTheme ? "border-gray-300" : "border-white/15"} bg-white/90 px-5 py-6 text-black placeholder:text-muted-foreground`}
                    {...register("customerPhone")}
                  />
                  <FieldError id={`${formId}-phone-error`}>
                    {errors.customerPhone?.message}
                  </FieldError>
                </Field>
              </FieldGroup>

              <Field>
                <FieldLabel
                  htmlFor={`${formId}-address`}
                  className={fieldLabelClass}
                >
                  সম্পূর্ণ ঠিকানা <span aria-hidden="true">*</span>
                </FieldLabel>
                <Textarea
                  id={`${formId}-address`}
                  required
                  minLength={5}
                  maxLength={500}
                  autoComplete="street-address"
                  placeholder="বাসা, রোড, এলাকা ও জেলার নাম লিখুন"
                  rows={3}
                  aria-invalid={Boolean(errors.customerAddress)}
                  aria-describedby={
                    errors.customerAddress
                      ? `${formId}-address-error`
                      : undefined
                  }
                  className={`mt-2 h-26 min-h-20 resize-none rounded-2xl ${isLightTheme ? "border-gray-300" : "border-white/15"} bg-white/90 px-5 py-6 text-black placeholder:text-muted-foreground`}
                  {...register("customerAddress")}
                />
                <FieldError id={`${formId}-address-error`}>
                  {errors.customerAddress?.message}
                </FieldError>
              </Field>

              <FieldGroup className="grid items-center gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel
                    htmlFor={`${formId}-delivery`}
                    className={fieldLabelClass}
                  >
                    ডেলিভারি এলাকা <span aria-hidden="true">*</span>
                  </FieldLabel>
                  <Controller
                    control={control}
                    name="deliveryArea"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger
                          id={`${formId}-delivery`}
                          name="deliveryArea"
                          aria-invalid={Boolean(errors.deliveryArea)}
                          aria-describedby={
                            errors.deliveryArea
                              ? `${formId}-delivery-error`
                              : undefined
                          }
                          className={`mt-2 h-12 w-full rounded-2xl ${isLightTheme ? "border-gray-300" : "border-white/15"} bg-white/90 px-5 py-6 text-base text-black`}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="Inside Dhaka">
                              ঢাকার ভিতরে — {formatBdt(props.delivery?.insideDhakaFee ?? 70)}
                            </SelectItem>
                            <SelectItem value="Sub-Dhaka">
                              ঢাকা সাব-শহর — {formatBdt(props.delivery?.subDhakaFee ?? 120)}
                            </SelectItem>
                            <SelectItem value="Outside Dhaka">
                              ঢাকার বাইরে — {formatBdt(props.delivery?.outsideDhakaFee ?? 120)}
                            </SelectItem>
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    )}
                  />
                  <FieldError id={`${formId}-delivery-error`}>
                    {errors.deliveryArea?.message}
                  </FieldError>
                </Field>
                <div>
                  <span className={`block text-sm font-semibold ${fieldLabelClass}`}>
                    পরিমাণ
                  </span>
                  <div
                    className={`mt-2 flex min-h-12 items-center justify-between rounded-lg border px-2 ${isLightTheme ? "border-gray-200 bg-gray-50 text-[#171717]" : "border-white/15 bg-black/20"}`}
                  >
                    <button
                      type="button"
                      aria-label="পরিমাণ কমান"
                      disabled={quantity <= 1}
                      onClick={() =>
                        setValue("quantity", Math.max(1, quantity - 1), {
                          shouldValidate: true,
                        })
                      }
                      className={`flex size-9 items-center justify-center rounded-md disabled:opacity-40 ${isLightTheme ? "text-gray-600" : "text-white/75"}`}
                    >
                      <Minus className="size-4" />
                    </button>
                    <output aria-live="polite" className="font-bold">
                      {quantity}
                    </output>
                    <button
                      type="button"
                      aria-label="পরিমাণ বাড়ান"
                      disabled={quantity >= maxQty}
                      onClick={() =>
                        setValue("quantity", Math.min(maxQty, quantity + 1), {
                          shouldValidate: true,
                        })
                      }
                      className={`flex size-9 items-center justify-center rounded-md disabled:opacity-40 ${isLightTheme ? "text-gray-600" : "text-white/75"}`}
                    >
                      <Plus className="size-4" />
                    </button>
                  </div>
                  <FieldError>{errors.quantity?.message}</FieldError>
                </div>
              </FieldGroup>

              <div
                className={`rounded-2xl border-2 p-4 ${props.styles?.formBorderColor} ${isLightTheme ? "bg-gray-50" : "bg-white/5"}`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <FieldLabel
                    htmlFor={`${formId}-coupon`}
                    className={fieldLabelClass}
                  >
                    কুপন কোড
                    <span
                      className={`font-normal ${isLightTheme ? "text-gray-500" : "text-white/40"}`}
                    >
                      (ঐচ্ছিক)
                    </span>
                  </FieldLabel>
                  <div className="flex w-full gap-2">
                    <Input
                      id={`${formId}-coupon`}
                      name="couponCode"
                      value={couponInput}
                      maxLength={32}
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      placeholder="কুপন কোড"
                      disabled={couponBusy || Boolean(appliedCoupon)}
                      onChange={(event) => setCouponInput(event.target.value)}
                      onKeyDown={handleCouponKeyDown}
                      className={`h-12 flex-1 rounded-2xl ${isLightTheme ? "border-gray-300" : "border-white/15"} bg-white/90 px-5 text-black uppercase`}
                    />
                    {appliedCoupon ? (
                      <Button
                        type="button"
                        variant="link"
                        onClick={removeCoupon}
                        className={`h-12 shrink-0 rounded-2xl px-4 hover:no-underline ${accentBg} ${isLightTheme ? "text-white" : props.theme?.textColor ?? "text-slate-950"}`}
                      >
                        <X className="size-4" />Remove
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="link"
                        disabled={couponBusy || !couponInput.trim()}
                        onClick={() => void applyCoupon()}
                        className={`h-12 shrink-0 rounded-2xl px-4 hover:no-underline disabled:opacity-50 ${accentBg} ${isLightTheme ? "text-white" : props.theme?.textColor ?? "text-slate-950"}`}
                      >
                        <Tag className="size-4" />
                        {couponBusy ? "Checking…" : "Apply"}
                      </Button>
                    )}
                  </div>
                  {appliedCoupon ? (
                    <p
                      className={`flex items-center gap-2 text-sm font-bold ${accentText}`}
                      role="status"
                    >
                      <CheckCircle2 className="size-4" />
                      {appliedCoupon.code} প্রয়োগ হয়েছে — -{formatBdt(appliedCoupon.discountAmount)}
                    </p>
                  ) : null}
                  {couponError ? (
                    <p className="flex items-center gap-2 text-sm font-semibold text-[#dc2626]" role="alert">
                      <TriangleAlert className="size-4" /> {couponError}
                    </p>
                  ) : null}
                </div>
              </div>

              <Field>
                <FieldLabel
                  htmlFor={`${formId}-notes`}
                  className={fieldLabelClass}
                >
                  অতিরিক্ত তথ্য
                  <span
                    className={`font-normal ${isLightTheme ? "text-gray-500" : "text-white/40"}`}
                  >
                    (ঐচ্ছিক)
                  </span>
                </FieldLabel>
                <Textarea
                  id={`${formId}-notes`}
                  placeholder="কোনো নির্দেশনা থাকলে লিখুন"
                  rows={2}
                  maxLength={500}
                  aria-invalid={Boolean(errors.notes)}
                  aria-describedby={errors.notes ? `${formId}-notes-error` : undefined}
                  className={`mt-2 h-26 min-h-20 resize-none rounded-2xl ${isLightTheme ? "border-gray-300" : "border-white/15"} bg-white/90 px-5 py-6 text-black placeholder:text-muted-foreground`}
                  {...register("notes")}
                />
                <FieldError id={`${formId}-notes-error`}>
                  {errors.notes?.message}
                </FieldError>
              </Field>
            </FieldGroup>

            {unavailableNotice ? (
              <p
                className="flex items-center gap-2 rounded-xl border-2 border-[#dc2626] px-4 py-3 text-sm font-bold text-[#dc2626]"
                role="alert"
              >
                <TriangleAlert className="size-4" /> {unavailableNotice}
              </p>
            ) : null}
            {submitError ? (
              <p
                className="flex items-center gap-2 rounded-xl border-2 border-[#dc2626] px-4 py-3 text-sm font-semibold text-[#dc2626]"
                role="alert"
              >
                <TriangleAlert className="size-4" /> {submitError}
              </p>
            ) : null}

            <div
              className={`${props.styles?.formBorderColor} rounded-xl border-2 px-4 py-2 ${isLightTheme ? "bg-gray-50" : "bg-white/5"}`}
            >
              <div
                className={`flex justify-between gap-4 py-3 text-base ${isLightTheme ? "text-gray-600" : "text-white/65"}`}
              >
                <span>পণ্যের মূল্য</span>
                <span>{formatBdt(subtotal)}</span>
              </div>
              {discountAmount > 0 ? (
                <div
                  className={`flex justify-between gap-4 py-3 text-base ${accentText}`}
                >
                  <span>কুপন ছাড়</span>
                  <span>-{formatBdt(discountAmount)}</span>
                </div>
              ) : null}
              <div
                className={`flex justify-between gap-4 ${props.styles?.formBorderColor} border-b-2 py-3 text-base ${isLightTheme ? "text-gray-600" : "text-white/65"}`}
              >
                <span className="flex items-center gap-2">
                  ডেলিভারি চার্জ
                  {deliveryCharge === 0 ? (
                    <span
                      className={`rounded-md px-2 py-0.5 text-xs font-bold ${accentText}`}
                    >
                      ফ্রি ডেলিভারি
                    </span>
                  ) : null}
                </span>
                <span>
                  {deliveryCharge === 0 ? "৳ ০" : formatBdt(deliveryCharge)}
                </span>
              </div>
              <div
                className={`flex justify-between gap-4 py-3 text-xl font-bold ${isLightTheme ? "text-[#171717]" : "text-white"}`}
              >
                <span>মোট মূল্য</span>
                <span className={accentText}>{formatBdt(total)}</span>
              </div>
            </div>

            <motion.div
              whileHover="hover"
              whileTap={{ scale: 0.98 }}
              variants={{ hover: { scale: 1.04 } }}
              transition={{ duration: 0.2, ease: "easeOut" }}
            >
              <Button
                type="submit"
                variant="link"
                size="lg"
                disabled={isSubmitting || isUnavailable}
                className={`relative h-18 w-full justify-center gap-2 overflow-hidden rounded-2xl ${accentBg} px-6 py-5 text-xl font-bold disabled:opacity-60 ${isLightTheme ? "text-white" : props.theme?.textColor ?? "text-slate-950"} hover:no-underline sm:py-6`}
              >
                <motion.div
                  initial={{ x: "-100%" }}
                  variants={{ hover: { x: "100%" } }}
                  transition={{ duration: 0.3, ease: "easeInOut" }}
                  className="pointer-events-none absolute inset-0 bg-white/20"
                />
                <ShoppingCart className="size-8" />
                <span>
                  {isSubmitting
                    ? "অর্ডার হচ্ছে…"
                    : isUnavailable
                      ? "অর্ডার এখন নেওয়া যাচ্ছে না"
                      : (props.ctaLabel?.trim() || "অর্ডার নিশ্চিত করুন")}
                </span>
              </Button>
            </motion.div>
            <div className="mx-auto flex w-fit items-center gap-2 text-base text-[#10B981]">
              <ShieldCheck size={16} /> পণ্য হাতে পেয়ে টাকা পরিশোধ করুন
            </div>
          </div>
        </form>

        <div
          className={`mt-8 grid grid-cols-2 gap-3 border-t pt-6 text-center sm:grid-cols-4 ${isLightTheme ? "border-gray-200" : "border-white/10"}`}
        >
          {trustBadges.map(({ label, icon }) => (
            <div
              key={label}
              className={`flex min-h-14 flex-col items-center justify-center gap-2 rounded-lg px-2 text-xs font-bold uppercase ${isLightTheme ? "text-gray-500" : "text-white/60"}`}
            >
              {icon}
              {label}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

export default OrderForm
