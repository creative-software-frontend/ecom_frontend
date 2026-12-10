import { useEffect, useRef, useState, type FormEvent } from "react"
import {
  Eye,
  ImagePlus,
  Loader2,
  Lock,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react"
import { DialogShell } from "../../components/common/DialogShell"
import { InlineNotice } from "../../components/common/InlineNotice"
import {
  StatusBadge,
  type StatusBadgeVariant,
} from "../../components/common/StatusBadge"
import {
  FormField,
  FormTextarea,
} from "../../components/settings/SettingsField"
import { useAuth } from "../../auth/AuthProvider"
import {
  IMAGE_ACCEPT_ATTRIBUTE,
  validateImageFile,
} from "../../lib/imageUpload"
import { formatOrderDate } from "../../lib/orderStatus"
import {
  isStoreOwnedUrl,
  resetShopDemoStatus,
  submitForShop,
  useOwnershipPreviewStore,
  type OwnershipShopIdentity,
  type OwnershipStatus,
  type OwnershipSubmission,
} from "../../lib/ownershipPreviewStore"

type DetailField =
  | "fullName"
  | "nidNumber"
  | "dateOfBirth"
  | "fatherOrHusbandName"
  | "motherName"
  | "address"

type DocumentField = "profilePhotoUrl" | "nidFrontUrl" | "nidBackUrl"

type FormErrorKey = DetailField | DocumentField | "confirmed"

type OwnershipFormValues = {
  profilePhotoUrl: string | null
  nidFrontUrl: string | null
  nidBackUrl: string | null
  fullName: string
  nidNumber: string
  dateOfBirth: string
  fatherOrHusbandName: string
  motherName: string
  address: string
}

type FormErrors = Partial<Record<FormErrorKey, string>>

type FileErrors = Partial<Record<DocumentField, string>>

type Notice = { tone: "success" | "error"; message: string }

type ZoomTarget = { url: string; label: string }

const NID_PATTERN = /^(\d{10}|\d{13}|\d{17})$/

const TODAY_ISO = new Date().toISOString().slice(0, 10)

const DETAIL_FIELDS: readonly DetailField[] = [
  "fullName",
  "nidNumber",
  "dateOfBirth",
  "fatherOrHusbandName",
  "motherName",
  "address",
]

const SAMPLE_EXTRACTED_DETAILS: Record<DetailField, string> = {
  fullName: "Md. Rashidul Islam",
  nidNumber: "1990123456789",
  dateOfBirth: "1990-05-14",
  fatherOrHusbandName: "Md. Abdul Karim",
  motherName: "Mst. Rahima Begum",
  address: "House 12, Road 4, Mirpur-10, Dhaka 1216",
}

const STATUS_META: Record<
  OwnershipStatus,
  { label: string; variant: StatusBadgeVariant }
> = {
  unverified: { label: "Unverified", variant: "info" },
  pending: { label: "Pending Review", variant: "warning" },
  verified: { label: "Verified", variant: "success" },
  rejected: { label: "Rejected", variant: "danger" },
}

const FIELD_IDS: Record<FormErrorKey, string> = {
  profilePhotoUrl: "ownership-profile-photo-upload",
  nidFrontUrl: "ownership-nid-front-upload",
  nidBackUrl: "ownership-nid-back-upload",
  fullName: "ownership-full-name",
  nidNumber: "ownership-nid-number",
  dateOfBirth: "ownership-date-of-birth",
  fatherOrHusbandName: "ownership-father-name",
  motherName: "ownership-mother-name",
  address: "ownership-address",
  confirmed: "ownership-confirm",
}

const ERROR_FIELD_ORDER: readonly FormErrorKey[] = [
  "profilePhotoUrl",
  "nidFrontUrl",
  "nidBackUrl",
  "fullName",
  "nidNumber",
  "dateOfBirth",
  "address",
  "confirmed",
]

const EMPTY_FORM: OwnershipFormValues = {
  profilePhotoUrl: null,
  nidFrontUrl: null,
  nidBackUrl: null,
  fullName: "",
  nidNumber: "",
  dateOfBirth: "",
  fatherOrHusbandName: "",
  motherName: "",
  address: "",
}

const FLAT_DIALOG_PANEL =
  "flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface)"

function toFormValues(record: OwnershipSubmission | null): OwnershipFormValues {
  if (!record) return EMPTY_FORM
  return {
    profilePhotoUrl: record.profilePhotoUrl,
    nidFrontUrl: record.nidFrontUrl,
    nidBackUrl: record.nidBackUrl,
    fullName: record.fullName,
    nidNumber: record.nidNumber,
    dateOfBirth: record.dateOfBirth,
    fatherOrHusbandName: record.fatherOrHusbandName,
    motherName: record.motherName,
    address: record.address,
  }
}

function releaseUnstoredBlobs(
  values: Pick<OwnershipFormValues, DocumentField>
): void {
  for (const url of [
    values.profilePhotoUrl,
    values.nidFrontUrl,
    values.nidBackUrl,
  ]) {
    if (url?.startsWith("blob:") && !isStoreOwnedUrl(url)) {
      URL.revokeObjectURL(url)
    }
  }
}

function validateOwnershipForm(
  values: OwnershipFormValues,
  confirmed: boolean
): FormErrors {
  const errors: FormErrors = {}

  if (!values.profilePhotoUrl) {
    errors.profilePhotoUrl = "Owner profile photo is required."
  }
  if (!values.nidFrontUrl) {
    errors.nidFrontUrl = "NID front side image is required."
  }
  if (!values.nidBackUrl) {
    errors.nidBackUrl = "NID back side image is required."
  }

  const fullName = values.fullName.trim()
  if (!fullName) {
    errors.fullName = "Full name is required."
  } else if (fullName.length < 3) {
    errors.fullName = "Full name must be at least 3 characters."
  }

  const nidNumber = values.nidNumber.trim()
  if (!nidNumber) {
    errors.nidNumber = "NID number is required."
  } else if (!NID_PATTERN.test(nidNumber)) {
    errors.nidNumber = "NID number must be 10, 13, or 17 digits."
  }

  if (!values.dateOfBirth) {
    errors.dateOfBirth = "Date of birth is required."
  } else {
    const parsed = new Date(`${values.dateOfBirth}T00:00:00`)
    if (Number.isNaN(parsed.getTime())) {
      errors.dateOfBirth = "Enter a valid date of birth."
    } else if (parsed.getTime() > Date.now()) {
      errors.dateOfBirth = "Date of birth cannot be in the future."
    }
  }

  const address = values.address.trim()
  if (!address) {
    errors.address = "Present / NID address is required."
  } else if (address.length < 5) {
    errors.address = "Address must be at least 5 characters."
  }

  if (!confirmed) {
    errors.confirmed = "Please confirm the declaration before submitting."
  }

  return errors
}

function AutoFilledBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-(--border-light) bg-(--primary-soft) px-1.5 py-0.5 text-xs font-medium text-(--primary)">
      <Sparkles className="size-3" aria-hidden="true" />
      Auto-filled
    </span>
  )
}

type DocumentUploadCardProps = {
  label: string
  imageUrl: string | null
  imageAlt: string
  hint: string
  aspectClassName: string
  objectFitClassName: string
  uploadButtonId: string
  disabled: boolean
  error?: string
  onFile: (file: File | null) => void
  onRemove: () => void
  onZoom: (target: ZoomTarget) => void
}

function DocumentUploadCard({
  label,
  imageUrl,
  imageAlt,
  hint,
  aspectClassName,
  objectFitClassName,
  uploadButtonId,
  disabled,
  error,
  onFile,
  onRemove,
  onZoom,
}: DocumentUploadCardProps) {
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-3">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold text-(--text-primary)">
          {label} <span className="text-(--status-cancelled-text)">*</span>
        </p>
        <span className="shrink-0 text-xs text-(--text-muted)">{hint}</span>
      </div>

      <div
        className={`mt-2 overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface) ${aspectClassName}`}
      >
        {imageUrl ? (
          <button
            type="button"
            onClick={() => onZoom({ url: imageUrl, label: imageAlt })}
            className="group relative block size-full"
            aria-label={`Zoom ${imageAlt}`}
          >
            <img
              src={imageUrl}
              alt={imageAlt}
              className={`size-full ${objectFitClassName}`}
            />
            <span className="absolute inset-0 hidden items-center justify-center gap-1 bg-black/40 text-xs font-medium text-white group-hover:flex">
              <Eye className="size-4" aria-hidden="true" /> Zoom
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={disabled}
            className="flex size-full flex-col items-center justify-center gap-1 text-(--text-muted) transition-colors hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-60"
            aria-label={`Upload ${imageAlt}`}
          >
            <ImagePlus className="size-5" aria-hidden="true" />
            <span className="text-xs font-medium">Click to upload</span>
            <span className="text-xs">JPEG, PNG or WebP · max 5 MB</span>
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={IMAGE_ACCEPT_ATTRIBUTE}
        className="sr-only"
        tabIndex={-1}
        disabled={disabled}
        aria-label={`Choose ${imageAlt} file`}
        onChange={(event) => {
          onFile(event.target.files?.[0] ?? null)
          event.currentTarget.value = ""
        }}
      />

      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          id={uploadButtonId}
          onClick={() => inputRef.current?.click()}
          disabled={disabled}
          className="inline-flex h-7 items-center gap-1 rounded-md border border-(--border-light) bg-(--bg-surface) px-2 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Upload className="size-3" aria-hidden="true" />
          {imageUrl ? "Replace" : "Upload"}
        </button>
        {imageUrl ? (
          <button
            type="button"
            onClick={onRemove}
            disabled={disabled}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-(--border-light) bg-(--bg-surface) px-2 text-xs font-medium text-(--status-cancelled-text) transition-colors hover:bg-(--status-cancelled-bg)/50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 className="size-3" aria-hidden="true" /> Remove
          </button>
        ) : null}
      </div>

      {error ? (
        <p className="mt-1 text-xs font-medium text-(--status-cancelled-text)">
          {error}
        </p>
      ) : null}
    </div>
  )
}

export default function OwnershipPage() {
  const { state } = useAuth()
  const { submissions } = useOwnershipPreviewStore()

  const user = state.status === "authenticated" ? state.user : null
  const shop: OwnershipShopIdentity = {
    id: user?.shop?.id ?? user?.shopId ?? 0,
    name: user?.shop?.name ?? "Your Shop",
    email: user?.email ?? "",
  }

  const record =
    shop.id === 0
      ? null
      : (submissions.find((item) => item.shopId === shop.id) ?? null)
  const recordKey = record
    ? `${record.id}:${record.status}:${record.submittedAt ?? ""}:${record.reviewedAt ?? ""}:${record.adminNote ?? ""}`
    : "new"
  const [notice, setNotice] = useState<Notice | null>(null)

  return (
    <OwnershipWorkflow
      key={recordKey}
      shop={shop}
      record={record}
      notice={notice}
      onNotice={setNotice}
    />
  )
}

type OwnershipWorkflowProps = {
  shop: OwnershipShopIdentity
  record: OwnershipSubmission | null
  notice: Notice | null
  onNotice: (notice: Notice | null) => void
}

function OwnershipWorkflow({
  shop,
  record,
  notice,
  onNotice,
}: OwnershipWorkflowProps) {
  const status: OwnershipStatus = record?.status ?? "unverified"
  const statusMeta = STATUS_META[status]

  const [form, setForm] = useState<OwnershipFormValues>(() =>
    toFormValues(record)
  )
  const [confirmed, setConfirmed] = useState(false)
  const [editing, setEditing] = useState(false)
  const [extracting, setExtracting] = useState(false)
  const [autoFilled, setAutoFilled] = useState<DetailField[]>([])
  const [errors, setErrors] = useState<FormErrors>({})
  const [fileErrors, setFileErrors] = useState<FileErrors>({})
  const [dismissedBannerKey, setDismissedBannerKey] = useState<string | null>(
    null
  )
  const [zoomTarget, setZoomTarget] = useState<ZoomTarget | null>(null)

  const formRef = useRef(form)
  const extractTimerRef = useRef<number | null>(null)

  const locked =
    status === "verified" || (status === "pending" && !editing)
  const canExtract = Boolean(form.nidFrontUrl || form.nidBackUrl)

  useEffect(() => {
    formRef.current = form
  }, [form])

  // Never leak unsubmitted preview blobs; store-owned URLs are kept alive.
  useEffect(() => {
    return () => {
      releaseUnstoredBlobs(formRef.current)
    }
  }, [])

  useEffect(() => {
    return () => {
      if (extractTimerRef.current !== null) {
        window.clearTimeout(extractTimerRef.current)
      }
    }
  }, [])

  function clearError(key: FormErrorKey) {
    setErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  function clearFileError(key: DocumentField) {
    setFileErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  function updateDetail(key: DetailField, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }))
    clearError(key)
    setAutoFilled((prev) => prev.filter((item) => item !== key))
  }

  function handleDocumentFile(key: DocumentField, file: File | null) {
    clearError(key)
    clearFileError(key)
    if (!file) return

    const validation = validateImageFile(file)
    if (validation) {
      setFileErrors((prev) => ({ ...prev, [key]: validation }))
      return
    }

    const previousUrl = form[key]
    const nextUrl = URL.createObjectURL(file)
    setForm((prev) => ({ ...prev, [key]: nextUrl }))

    if (previousUrl?.startsWith("blob:") && !isStoreOwnedUrl(previousUrl)) {
      URL.revokeObjectURL(previousUrl)
    }
  }

  function handleRemoveDocument(key: DocumentField) {
    const previousUrl = form[key]
    setForm((prev) => ({ ...prev, [key]: null }))
    clearError(key)
    clearFileError(key)

    if (previousUrl?.startsWith("blob:") && !isStoreOwnedUrl(previousUrl)) {
      URL.revokeObjectURL(previousUrl)
    }
    if (zoomTarget?.url === previousUrl) setZoomTarget(null)
  }

  function handleAutoExtract() {
    if (locked || extracting || !canExtract) return

    setExtracting(true)
    extractTimerRef.current = window.setTimeout(() => {
      setForm((prev) => ({ ...prev, ...SAMPLE_EXTRACTED_DETAILS }))
      setAutoFilled([...DETAIL_FIELDS])
      setErrors((prev) => {
        const next = { ...prev }
        for (const key of DETAIL_FIELDS) delete next[key]
        return next
      })
      setExtracting(false)
      onNotice({
        tone: "success",
        message:
          "Simulated OCR completed. Verify or edit every auto-filled detail before submitting.",
      })
      extractTimerRef.current = null
    }, 650)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (locked || extracting) return

    const nextErrors = validateOwnershipForm(form, confirmed)
    setErrors(nextErrors)

    const firstErrorKey = ERROR_FIELD_ORDER.find((key) => nextErrors[key])
    if (firstErrorKey) {
      onNotice({
        tone: "error",
        message: "Please fix the highlighted fields before submitting.",
      })
      document.getElementById(FIELD_IDS[firstErrorKey])?.focus()
      return
    }

    submitForShop(
      shop,
      {
        fullName: form.fullName,
        nidNumber: form.nidNumber,
        dateOfBirth: form.dateOfBirth,
        fatherOrHusbandName: form.fatherOrHusbandName,
        motherName: form.motherName,
        address: form.address,
      },
      {
        profilePhotoUrl: form.profilePhotoUrl,
        nidFrontUrl: form.nidFrontUrl,
        nidBackUrl: form.nidBackUrl,
      }
    )
    onNotice({
      tone: "success",
      message:
        "Ownership documents submitted. Super Admin review is now pending.",
    })
  }

  function handleResetDemo() {
    if (!record) return
    resetShopDemoStatus(record.shopId)
    onNotice({
      tone: "success",
      message: "Demo state reset to unverified. All preview data cleared.",
    })
  }

  const bannerKey = `${status}:${record?.reviewedAt ?? ""}:${record?.adminNote ?? ""}`
  const showBanner = status !== "unverified" && dismissedBannerKey !== bannerKey

  return (
    <div className="min-w-0 space-y-4 bg-(--bg-app) p-4 sm:p-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-(--text-primary)">
              Shop Ownership Verification
            </h1>
            <StatusBadge
              variant={statusMeta.variant}
              label={statusMeta.label}
              ariaLive="polite"
            />
            <span className="inline-flex items-center rounded-full border border-(--border-light) bg-(--bg-surface-hover) px-2 py-0.5 text-xs font-semibold text-(--text-muted)">
              Preview UI
            </span>
          </div>
          <p className="mt-0.5 text-sm text-(--text-muted)">
            Upload your owner photo and NID, extract the details, and submit
            them for Super Admin verification.
          </p>
        </div>
        <button
          type="button"
          onClick={handleResetDemo}
          disabled={!record}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-muted) transition-colors hover:bg-(--bg-surface-hover) hover:text-(--text-primary) disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw className="size-3.5" aria-hidden="true" /> Reset Demo
        </button>
      </header>

      {showBanner ? (
        <InlineNotice
          message={
            status === "rejected"
              ? `Ownership was rejected. Reason: ${record?.adminNote ?? "No reason provided."} Update your details and resubmit.`
              : status === "pending"
                ? "Verification under review. Details are locked until Super Admin completes review."
                : `Ownership verified on ${formatOrderDate(
                    record?.reviewedAt ?? record?.submittedAt ?? ""
                  )}. Your details are locked.`
          }
          variant={status === "rejected" ? "error" : "success"}
          ariaLive={status === "rejected" ? "assertive" : "polite"}
          dismissLabel="Dismiss verification status notice"
          onDismiss={() => setDismissedBannerKey(bannerKey)}
          className={
            status === "rejected"
              ? "flex flex-wrap items-center justify-between gap-3 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-4 py-2.5 text-sm text-(--status-cancelled-text)"
              : status === "pending"
                ? "flex flex-wrap items-center justify-between gap-3 rounded-md border border-(--status-pending-bg) bg-(--status-pending-bg)/50 px-4 py-2.5 text-sm text-(--status-pending-text)"
                : "flex flex-wrap items-center justify-between gap-3 rounded-md border border-(--status-delivered-bg) bg-(--status-delivered-bg)/50 px-4 py-2.5 text-sm text-(--status-delivered-text)"
          }
          dismissClassName="rounded p-1 text-xs font-medium transition-colors hover:bg-black/5"
        >
          {status === "pending" ? (
            editing ? (
              <span className="text-xs font-medium">
                Editing enabled for preview — resubmit to return to review.
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-(--status-pending-text)/30 bg-(--bg-surface) px-2 text-xs font-medium text-(--status-pending-text) transition-colors hover:bg-(--status-pending-bg)"
              >
                <Pencil className="size-3" aria-hidden="true" /> Edit / Resubmit
              </button>
            )
          ) : null}
        </InlineNotice>
      ) : null}

      {notice ? (
        <InlineNotice
          message={notice.message}
          variant={notice.tone}
          ariaLive={notice.tone === "error" ? "assertive" : "polite"}
          dismissLabel="Dismiss notification"
          onDismiss={() => onNotice(null)}
          className={
            notice.tone === "error"
              ? "flex items-center justify-between gap-3 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-4 py-2.5 text-sm text-(--status-cancelled-text)"
              : "flex items-center justify-between gap-3 rounded-md border border-(--status-delivered-bg) bg-(--status-delivered-bg)/50 px-4 py-2.5 text-sm text-(--status-delivered-text)"
          }
          dismissClassName="rounded p-1 text-xs font-medium transition-colors hover:bg-black/5"
        />
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section
          className="lg:col-span-5"
          aria-label="Identity documents"
        >
          <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-(--text-primary)">
                Identity Documents
              </h2>
              <span className="text-xs text-(--text-muted)">
                3 required
              </span>
            </div>

            <div className="mt-3 space-y-3">
              <DocumentUploadCard
                label="Owner Profile Photo"
                imageUrl={form.profilePhotoUrl}
                imageAlt="Owner profile photo"
                hint="Square"
                aspectClassName="aspect-square w-full"
                objectFitClassName="object-cover"
                uploadButtonId={FIELD_IDS.profilePhotoUrl}
                disabled={locked}
                error={fileErrors.profilePhotoUrl ?? errors.profilePhotoUrl}
                onFile={(file) => handleDocumentFile("profilePhotoUrl", file)}
                onRemove={() => handleRemoveDocument("profilePhotoUrl")}
                onZoom={setZoomTarget}
              />

              <DocumentUploadCard
                label="NID Card (Front Side)"
                imageUrl={form.nidFrontUrl}
                imageAlt="NID card front side"
                hint="Landscape"
                aspectClassName="aspect-[1.6/1] w-full"
                objectFitClassName="object-contain"
                uploadButtonId={FIELD_IDS.nidFrontUrl}
                disabled={locked}
                error={fileErrors.nidFrontUrl ?? errors.nidFrontUrl}
                onFile={(file) => handleDocumentFile("nidFrontUrl", file)}
                onRemove={() => handleRemoveDocument("nidFrontUrl")}
                onZoom={setZoomTarget}
              />

              <DocumentUploadCard
                label="NID Card (Back Side)"
                imageUrl={form.nidBackUrl}
                imageAlt="NID card back side"
                hint="Landscape"
                aspectClassName="aspect-[1.6/1] w-full"
                objectFitClassName="object-contain"
                uploadButtonId={FIELD_IDS.nidBackUrl}
                disabled={locked}
                error={fileErrors.nidBackUrl ?? errors.nidBackUrl}
                onFile={(file) => handleDocumentFile("nidBackUrl", file)}
                onRemove={() => handleRemoveDocument("nidBackUrl")}
                onZoom={setZoomTarget}
              />
            </div>

            <div className="mt-4 border-t border-(--border-light) pt-3">
              <button
                type="button"
                onClick={handleAutoExtract}
                disabled={!canExtract || extracting || locked}
                className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
              >
                {extracting ? (
                  <Loader2
                    className="size-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Sparkles
                    className="size-3.5 text-(--primary)"
                    aria-hidden="true"
                  />
                )}
                {extracting
                  ? "Extracting NID details…"
                  : "Auto-Extract from NID"}
              </button>
              <p className="mt-1.5 text-xs leading-relaxed text-(--text-muted)">
                {canExtract
                  ? "Simulated OCR reads the uploaded NID and fills the form. Review every field before submitting."
                  : "Upload the NID front or back side to enable auto-extract."}
              </p>
            </div>
          </div>
        </section>

        <section className="lg:col-span-7" aria-label="Owner details form">
          <form
            onSubmit={handleSubmit}
            className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4"
            noValidate
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-(--text-primary)">
                Extracted &amp; Editable Details
              </h2>
              <span className="text-xs text-(--text-muted)">
                {autoFilled.length > 0
                  ? `${autoFilled.length} field${autoFilled.length === 1 ? "" : "s"} auto-filled`
                  : "All fields stay editable"}
              </span>
            </div>

            <fieldset disabled={locked} className="mt-3 space-y-3">
              <legend className="sr-only">Owner details</legend>

              <FormField
                id={FIELD_IDS.fullName}
                name="fullName"
                label="Full Name (English)"
                required
                value={form.fullName}
                onChange={(event) =>
                  updateDetail("fullName", event.target.value)
                }
                placeholder="As printed on the NID card"
                maxLength={120}
                autoComplete="name"
                error={errors.fullName}
                rightSlot={
                  autoFilled.includes("fullName") ? (
                    <AutoFilledBadge />
                  ) : undefined
                }
              />

              <FormField
                id={FIELD_IDS.nidNumber}
                name="nidNumber"
                label="NID Number (10 / 13 / 17 digits)"
                required
                value={form.nidNumber}
                onChange={(event) =>
                  updateDetail(
                    "nidNumber",
                    event.target.value.replace(/\D/g, "").slice(0, 17)
                  )
                }
                placeholder="e.g. 1990123456789"
                inputMode="numeric"
                autoComplete="off"
                className="font-mono tabular-nums"
                error={errors.nidNumber}
                rightSlot={
                  autoFilled.includes("nidNumber") ? (
                    <AutoFilledBadge />
                  ) : undefined
                }
              />

              <FormField
                id={FIELD_IDS.dateOfBirth}
                name="dateOfBirth"
                label="Date of Birth"
                required
                type="date"
                max={TODAY_ISO}
                value={form.dateOfBirth}
                onChange={(event) =>
                  updateDetail("dateOfBirth", event.target.value)
                }
                className="tabular-nums"
                error={errors.dateOfBirth}
                rightSlot={
                  autoFilled.includes("dateOfBirth") ? (
                    <AutoFilledBadge />
                  ) : undefined
                }
              />

              <FormField
                id={FIELD_IDS.fatherOrHusbandName}
                name="fatherOrHusbandName"
                label="Father's / Husband's Name"
                value={form.fatherOrHusbandName}
                onChange={(event) =>
                  updateDetail("fatherOrHusbandName", event.target.value)
                }
                placeholder="Optional"
                maxLength={120}
                error={errors.fatherOrHusbandName}
                rightSlot={
                  autoFilled.includes("fatherOrHusbandName") ? (
                    <AutoFilledBadge />
                  ) : undefined
                }
              />

              <FormField
                id={FIELD_IDS.motherName}
                name="motherName"
                label="Mother's Name"
                value={form.motherName}
                onChange={(event) =>
                  updateDetail("motherName", event.target.value)
                }
                placeholder="Optional"
                maxLength={120}
                error={errors.motherName}
                rightSlot={
                  autoFilled.includes("motherName") ? (
                    <AutoFilledBadge />
                  ) : undefined
                }
              />

              <FormTextarea
                id={FIELD_IDS.address}
                name="address"
                label="Present / NID Address"
                required
                rows={3}
                value={form.address}
                onChange={(event) =>
                  updateDetail("address", event.target.value)
                }
                placeholder="House, road, area, district"
                maxLength={250}
                showCounter
                error={errors.address}
              />

              <div>
                <label
                  htmlFor={FIELD_IDS.confirmed}
                  className="flex items-start gap-2 text-xs leading-relaxed text-(--text-primary)"
                >
                  <input
                    id={FIELD_IDS.confirmed}
                    type="checkbox"
                    checked={confirmed}
                    onChange={(event) => {
                      setConfirmed(event.target.checked)
                      clearError("confirmed")
                    }}
                    className="mt-0.5 size-4 shrink-0 rounded border border-(--border-hover)"
                    aria-invalid={Boolean(errors.confirmed)}
                    aria-describedby={
                      errors.confirmed ? "ownership-confirm-error" : undefined
                    }
                  />
                  <span>
                    I confirm that all uploaded documents and details are
                    genuine and match my original NID card.{" "}
                    <span className="text-(--status-cancelled-text)">*</span>
                  </span>
                </label>
                {errors.confirmed ? (
                  <p
                    id="ownership-confirm-error"
                    className="mt-1 text-xs font-medium text-(--status-cancelled-text)"
                  >
                    {errors.confirmed}
                  </p>
                ) : null}
              </div>
            </fieldset>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-(--border-light) pt-3">
              <p className="text-xs text-(--text-muted)">
                {locked
                  ? status === "verified"
                    ? "Ownership is verified. Details are locked."
                    : "Details are locked while under review."
                  : "Preview only — nothing is sent to a server."}
              </p>
              <button
                type="submit"
                disabled={locked || extracting}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-(--primary) px-3 text-xs font-medium text-white transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
              >
                {locked ? (
                  <Lock className="size-3.5" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                )}
                {locked
                  ? "Details locked"
                  : status === "rejected"
                    ? "Resubmit for Verification"
                    : "Submit for Verification"}
              </button>
            </div>
          </form>
        </section>
      </div>

      {zoomTarget ? (
        <DialogShell
          title={zoomTarget.label}
          titleId="ownership-shop-zoom-title"
          icon={<Eye className="size-4" />}
          panelClassName={FLAT_DIALOG_PANEL}
          onClose={() => setZoomTarget(null)}
        >
          <div className="overflow-y-auto bg-(--bg-app) p-4">
            <img
              src={zoomTarget.url}
              alt={zoomTarget.label}
              className="mx-auto max-h-[70vh] w-auto rounded-md border border-(--border-light) object-contain"
            />
          </div>
          <div className="flex justify-end border-t border-(--border-light) bg-(--bg-surface) px-5 py-3">
            <button
              type="button"
              onClick={() => setZoomTarget(null)}
              className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
            >
              Close
            </button>
          </div>
        </DialogShell>
      ) : null}
    </div>
  )
}
