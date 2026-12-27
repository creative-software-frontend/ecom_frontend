import { useState, type FormEvent, type ReactNode } from "react"
import { AnimatePresence, motion } from "motion/react"
import { ArrowUpRight, Check, ChevronDown } from "lucide-react"
import {
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js"

import type { HomeContactConfig } from "@/data/homeConfig"
import CountrySelector, {
  DEFAULT_COUNTRY_CODE,
  getCountryByCode,
} from "./CountrySelector"
import HomeAction from "./HomeAction"
import HomeBadge from "./HomeBadge"
import { Reveal } from "./MotionReveal"
import SectionShell from "./SectionShell"

type ContactSectionProps = {
  config: HomeContactConfig
}

type ContactFormState = {
  fullName: string
  email: string
  phone: string
  country: string
  company: string
  companySize: string
  whatsapp: string
  service: string
  message: string
  website: string
  human: boolean
  sameAsPhone: boolean
}

type ContactErrorKey = "fullName" | "email" | "phone" | "company" | "human"
type ContactErrors = Partial<Record<ContactErrorKey, string>>

type DemoRequestErrorPayload = {
  message?: string
  errors?: Record<string, string>
}

const CONTACT_ERROR_KEYS: readonly ContactErrorKey[] = [
  "fullName",
  "email",
  "phone",
  "company",
  "human",
]

const EMPTY_FORM: ContactFormState = {
  fullName: "",
  email: "",
  phone: "",
  country: DEFAULT_COUNTRY_CODE,
  company: "",
  companySize: "",
  whatsapp: "",
  service: "",
  message: "",
  website: "",
  human: false,
  sameAsPhone: false,
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "")
}

/**
 * Mirrors the backend normaliser: keeps only the national digits, dropping any
 * pasted calling code and the national leading zero (e.g. `+880017…` → `17…`).
 */
function toNationalDigits(
  rawNumber: string,
  iso: CountryCode,
  dialCode: string
): string {
  const trimmed = rawNumber.trim()
  if (!trimmed) return ""

  const parsed = parsePhoneNumberFromString(trimmed, iso)
  if (parsed) return parsed.nationalNumber.replace(/^0+/, "")

  let digits = digitsOnly(trimmed)
  if (/^(\+|00)/.test(trimmed)) {
    if (digits.startsWith("00")) digits = digits.slice(2)
    const dial = digitsOnly(dialCode)
    if (dial && digits.startsWith(dial) && digits.length > dial.length) {
      digits = digits.slice(dial.length)
    }
  }

  return digits.replace(/^0+/, "")
}

const INPUT_CLASS =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-[var(--home-text-primary)] outline-none transition-colors placeholder:text-slate-400 focus:border-[var(--home-primary)] focus:ring-2 focus:ring-[var(--home-primary-soft)]"

const PHONE_INPUT_CLASS =
  "min-w-0 flex-1 rounded-r-xl bg-transparent px-3 py-3 text-sm text-[var(--home-text-primary)] outline-none placeholder:text-slate-400"

function FormField({
  htmlFor,
  label,
  error,
  children,
}: {
  htmlFor: string
  label: string
  error?: string
  children: ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="block text-sm font-medium text-(--home-text-primary)"
      >
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-xs font-medium text-(--home-danger)">{error}</p>
      ) : null}
    </div>
  )
}

export default function ContactSection({ config }: ContactSectionProps) {
  const [form, setForm] = useState<ContactFormState>(EMPTY_FORM)
  const [errors, setErrors] = useState<ContactErrors>({})
  const [submitted, setSubmitted] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const { fields } = config.form
  const { appointment } = config

  const updateField = <Key extends keyof ContactFormState>(
    key: Key,
    value: ContactFormState[Key]
  ) => {
    setForm((current) => ({ ...current, [key]: value }))
    setSubmitted(false)
    setSubmitError(null)
    if (errors[key as ContactErrorKey]) {
      setErrors((current) => {
        const next = { ...current }
        delete next[key as ContactErrorKey]
        return next
      })
    }
  }

  const handlePhoneChange = (value: string) => {
    setForm((current) => ({
      ...current,
      phone: value,
      ...(current.sameAsPhone ? { whatsapp: value } : null),
    }))
    setSubmitted(false)
    setSubmitError(null)
    if (errors.phone) {
      setErrors((current) => {
        const next = { ...current }
        delete next.phone
        return next
      })
    }
  }

  const handleSameAsPhoneChange = (checked: boolean) => {
    setForm((current) => ({
      ...current,
      sameAsPhone: checked,
      ...(checked ? { whatsapp: current.phone } : null),
    }))
    setSubmitted(false)
    setSubmitError(null)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSubmitting) return

    const country = getCountryByCode(form.country)
    const phoneNational = toNationalDigits(
      form.phone,
      country.code,
      country.dialCode
    )
    const whatsappNational = form.whatsapp.trim()
      ? toNationalDigits(form.whatsapp, country.code, country.dialCode)
      : null

    const nextErrors: ContactErrors = {}
    if (!form.fullName.trim()) nextErrors.fullName = config.form.requiredMessage
    if (!form.email.trim()) {
      nextErrors.email = config.form.requiredMessage
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      nextErrors.email = config.form.emailMessage
    }
    if (!form.phone.trim()) {
      nextErrors.phone = config.form.requiredMessage
    } else if (phoneNational.length < 6 || phoneNational.length > 15) {
      nextErrors.phone = config.form.phoneMessage
    }
    if (!form.company.trim()) nextErrors.company = config.form.requiredMessage
    if (!form.human) nextErrors.human = config.form.humanCheckMessage

    setErrors(nextErrors)
    setSubmitError(null)

    if (Object.keys(nextErrors).length > 0) return

    setIsSubmitting(true)
    try {
      const response = await fetch("/api/public/demo-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          fullName: form.fullName.trim(),
          email: form.email.trim(),
          phone: phoneNational,
          countryCode: country.dialCode,
          countryIso: country.code,
          countryName: country.name,
          whatsapp: whatsappNational,
          company: form.company.trim(),
          companySize: form.companySize.trim() || null,
          service: form.service.trim() || null,
          message: form.message.trim() || null,
          human: form.human,
          website: form.website,
        }),
      })

      let payload: unknown = null
      try {
        payload = await response.json()
      } catch {
        payload = null
      }

      if (response.status === 201) {
        setSubmitted(true)
        setErrors({})
        setForm(EMPTY_FORM)
        return
      }

      // Any non-201 response keeps the user's inputs intact.
      setSubmitted(false)
      const errorPayload: DemoRequestErrorPayload | null = isRecord(payload)
        ? {
            message:
              typeof payload.message === "string" ? payload.message : undefined,
            errors: isRecord(payload.errors)
              ? Object.fromEntries(
                  Object.entries(payload.errors).filter(
                    (entry): entry is [string, string] =>
                      typeof entry[1] === "string"
                  )
                )
              : undefined,
          }
        : null

      if (response.status === 422 && errorPayload?.errors) {
        const mappedErrors: ContactErrors = {}
        for (const key of CONTACT_ERROR_KEYS) {
          const message = errorPayload.errors[key]
          if (message) mappedErrors[key] = message
        }
        setErrors(mappedErrors)
        if (Object.keys(mappedErrors).length === 0) {
          setSubmitError(errorPayload.message ?? config.form.submitErrorMessage)
        }
        return
      }

      setSubmitError(errorPayload?.message ?? config.form.submitErrorMessage)
    } catch {
      setSubmitted(false)
      setSubmitError(config.form.submitErrorMessage)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <SectionShell id={config.id} className="bg-(--home-surface-soft)">
      <div className="grid gap-10 py-16 sm:py-20 lg:grid-cols-[0.95fr_1.05fr] lg:gap-14 lg:py-24">
        <Reveal className="max-w-xl">
          <HomeBadge>{config.badge}</HomeBadge>
          <h2 className="mt-6 text-3xl leading-tight font-semibold tracking-tight text-(--home-text-primary) sm:text-4xl lg:text-5xl">
            {config.title}
          </h2>
          <p className="mt-5 text-base leading-relaxed text-(--home-text-muted)">
            {config.subtitle}
          </p>

          <div className="relative mt-8 overflow-hidden rounded-2xl bg-linear-to-br from-(--home-primary) to-(--home-primary-hover) p-6 text-white shadow-[0_30px_60px_-35px_var(--home-primary)] sm:p-7">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-10 -right-10 size-40 rounded-full border border-white/10"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-12 -left-8 size-36 rounded-full border border-white/10"
            />

            <p className="text-xs font-medium tracking-wide text-white/60 uppercase">
              {appointment.title}
            </p>

            <div className="mt-4 flex items-center gap-3">
              <span className="flex size-12 items-center justify-center rounded-full bg-white/15 text-base font-semibold text-white ring-2 ring-white/20">
                {appointment.initials}
              </span>
              <div>
                <p className="text-base font-semibold">{appointment.name}</p>
                <p className="text-xs text-white/70">{appointment.role}</p>
              </div>
            </div>

            <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/85">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-2 animate-ping rounded-full bg-white opacity-70" />
                <span className="relative inline-flex size-2 rounded-full bg-white" />
              </span>
              {appointment.availability}
            </p>

            <p className="mt-4 text-sm leading-relaxed text-white/70">
              {appointment.note}
            </p>

            <HomeAction
              href={appointment.cta.href}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-(--home-primary) transition-colors hover:bg-(--home-primary-soft)"
            >
              {appointment.cta.label}
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </HomeAction>
          </div>
        </Reveal>

        <Reveal
          id="demo-form"
          className="scroll-mt-24 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_30px_70px_-50px_rgba(15,23,42,0.55)] sm:p-8"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-xl font-semibold tracking-tight text-(--home-text-primary)">
                {config.form.title}
              </h3>
              <p className="mt-1 text-sm text-(--home-text-muted)">
                {config.form.subtitle}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-(--home-surface-soft) px-3 py-1 text-xs font-medium text-(--home-text-muted)">
              <span className="size-1.5 rounded-full bg-(--home-success)" />
              {appointment.availability}
            </span>
          </div>

          <AnimatePresence initial={false}>
            {submitted ? (
              <motion.div
                key="contact-success"
                role="status"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.25, ease: "easeOut" }}
                className="mt-5 flex items-start gap-3 rounded-xl border border-(--home-success)/30 bg-(--home-success)/10 p-4 text-(--home-success)"
              >
                <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-(--home-success) text-white">
                  <Check className="size-3.5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold">
                    {config.form.successTitle}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed">
                    {config.form.successMessage}
                  </p>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>

          <AnimatePresence initial={false}>
            {submitError ? (
              <motion.div
                key="contact-error"
                role="alert"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                className="mt-5 rounded-xl border border-(--home-danger)/30 bg-(--home-danger)/10 p-4 text-sm font-medium text-(--home-danger)"
              >
                {submitError}
              </motion.div>
            ) : null}
          </AnimatePresence>

          <form className="mt-6 space-y-4" onSubmit={handleSubmit} noValidate>
            <input
              type="text"
              name="website"
              value={form.website}
              onChange={(event) => updateField("website", event.target.value)}
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              className="sr-only"
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <FormField
                  htmlFor="contact-full-name"
                  label={fields.fullNameLabel}
                  error={errors.fullName}
                >
                  <input
                    id="contact-full-name"
                    name="fullName"
                    type="text"
                    autoComplete="name"
                    value={form.fullName}
                    onChange={(event) =>
                      updateField("fullName", event.target.value)
                    }
                    placeholder={fields.fullNamePlaceholder}
                    className={INPUT_CLASS}
                  />
                </FormField>
              </div>

              <FormField
                htmlFor="contact-email"
                label={fields.emailLabel}
                error={errors.email}
              >
                <input
                  id="contact-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={(event) => updateField("email", event.target.value)}
                  placeholder={fields.emailPlaceholder}
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField
                htmlFor="contact-phone"
                label={fields.phoneLabel}
                error={errors.phone}
              >
                <div className="flex items-stretch rounded-xl border border-slate-200 bg-white transition-colors focus-within:border-(--home-primary) focus-within:ring-2 focus-within:ring-(--home-primary-soft)">
                  <CountrySelector
                    value={form.country}
                    onChange={(country) => updateField("country", country.code)}
                    ariaLabel="Phone country code"
                  />
                  <input
                    id="contact-phone"
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    value={form.phone}
                    onChange={(event) => handlePhoneChange(event.target.value)}
                    placeholder={fields.phonePlaceholder}
                    className={PHONE_INPUT_CLASS}
                  />
                </div>
              </FormField>

              <FormField
                htmlFor="contact-company"
                label={fields.companyLabel}
                error={errors.company}
              >
                <input
                  id="contact-company"
                  name="company"
                  type="text"
                  autoComplete="organization"
                  value={form.company}
                  onChange={(event) =>
                    updateField("company", event.target.value)
                  }
                  placeholder={fields.companyPlaceholder}
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField
                htmlFor="contact-company-size"
                label={fields.companySizeLabel}
              >
                <div className="relative">
                  <select
                    id="contact-company-size"
                    name="companySize"
                    value={form.companySize}
                    onChange={(event) =>
                      updateField("companySize", event.target.value)
                    }
                    className={`${INPUT_CLASS} appearance-none pr-10`}
                  >
                    <option value="" disabled>
                      {fields.companySizeLabel}
                    </option>
                    {fields.companySizeOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                </div>
              </FormField>

              <div className="space-y-2 sm:col-span-2">
                <FormField
                  htmlFor="contact-whatsapp"
                  label={fields.whatsappLabel}
                >
                  <div
                    className={`flex items-stretch rounded-xl border border-slate-200 bg-white transition-colors focus-within:border-(--home-primary) focus-within:ring-2 focus-within:ring-(--home-primary-soft) ${
                      form.sameAsPhone ? "opacity-70" : ""
                    }`}
                  >
                    <CountrySelector
                      value={form.country}
                      onChange={(country) =>
                        updateField("country", country.code)
                      }
                      ariaLabel="WhatsApp country code"
                      disabled={form.sameAsPhone}
                    />
                    <input
                      id="contact-whatsapp"
                      name="whatsapp"
                      type="tel"
                      autoComplete="tel"
                      value={form.whatsapp}
                      onChange={(event) =>
                        updateField("whatsapp", event.target.value)
                      }
                      disabled={form.sameAsPhone}
                      placeholder={fields.whatsappPlaceholder}
                      className={`${PHONE_INPUT_CLASS} disabled:cursor-not-allowed`}
                    />
                  </div>
                </FormField>
                <label
                  htmlFor="contact-whatsapp-same"
                  className="inline-flex cursor-pointer items-center gap-2 text-sm text-(--home-text-muted)"
                >
                  <input
                    id="contact-whatsapp-same"
                    type="checkbox"
                    checked={form.sameAsPhone}
                    onChange={(event) =>
                      handleSameAsPhoneChange(event.target.checked)
                    }
                    style={{ accentColor: "var(--home-primary)" }}
                    className="size-4 rounded border-slate-300"
                  />
                  {fields.sameAsPhoneLabel}
                </label>
              </div>
            </div>

            <FormField htmlFor="contact-service" label={fields.serviceLabel}>
              <div className="relative">
                <select
                  id="contact-service"
                  name="service"
                  value={form.service}
                  onChange={(event) =>
                    updateField("service", event.target.value)
                  }
                  className={`${INPUT_CLASS} appearance-none pr-10`}
                >
                  <option value="" disabled>
                    {fields.serviceLabel}
                  </option>
                  {fields.serviceOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
              </div>
            </FormField>

            <FormField htmlFor="contact-message" label={fields.messageLabel}>
              <textarea
                id="contact-message"
                name="message"
                rows={4}
                value={form.message}
                onChange={(event) => updateField("message", event.target.value)}
                placeholder={fields.messagePlaceholder}
                className={`${INPUT_CLASS} resize-none`}
              />
            </FormField>

            <div>
              <button
                type="button"
                role="checkbox"
                aria-checked={form.human}
                onClick={() => updateField("human", !form.human)}
                className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                  form.human
                    ? "border-[var(--home-success)]/40 bg-[var(--home-success)]/10"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <span
                  className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                    form.human
                      ? "border-[var(--home-success)] bg-[var(--home-success)] text-white"
                      : "border-slate-300 bg-white text-transparent"
                  }`}
                >
                  <Check className="size-3.5" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-medium text-(--home-text-primary)">
                    {config.form.humanCheckLabel}
                  </span>
                  <span className="mt-0.5 block text-xs text-(--home-text-muted)">
                    {config.form.humanCheckCaption}
                  </span>
                </span>
              </button>
              {errors.human ? (
                <p className="mt-1.5 text-xs font-medium text-(--home-danger)">
                  {errors.human}
                </p>
              ) : null}
            </div>

            <p className="text-xs leading-relaxed text-(--home-text-muted)">
              {config.form.privacyNote}
            </p>

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-(--home-primary) px-6 py-3 text-sm font-semibold text-white shadow-[0_18px_36px_-16px_var(--home-primary)] transition-colors hover:bg-(--home-primary-hover) disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              {isSubmitting ? "Submitting…" : config.form.submitLabel}
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </button>
          </form>
        </Reveal>
      </div>
    </SectionShell>
  )
}
