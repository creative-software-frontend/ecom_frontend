import { useRef, useState, type FormEvent } from "react"
import {
  Eye,
  ImagePlus,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react"
import { DialogShell } from "../../components/common/DialogShell"
import { ErrorState } from "../../components/common/ErrorState"
import { InlineNotice } from "../../components/common/InlineNotice"
import { LoadingState } from "../../components/common/LoadingState"
import {
  StatusBadge,
  type StatusBadgeVariant,
} from "../../components/common/StatusBadge"
import {
  FormField,
  FormTextarea,
} from "../../components/settings/SettingsField"
import { SettingsLayout } from "../../components/settings/SettingsLayout"
import { ApiError } from "../../api/client"
import { getErrorMessage } from "../../lib/errors"
import {
  IMAGE_ACCEPT_ATTRIBUTE,
  validateImageFile,
} from "../../lib/imageUpload"
import { formatOrderDate } from "../../lib/orderStatus"
import {
  useExtractOwnershipNidMutation,
  useShopOwnershipQuery,
  useSubmitOwnershipMutation,
  useUploadOwnershipDocumentMutation,
} from "../../hooks/useOwnershipQuery"
import type { OwnershipStatus, ShopOwnershipRecord } from "../../types/ownership"

type DetailField =
  | "fullName"
  | "nidNumber"
  | "dateOfBirth"
  | "fatherOrHusbandName"
  | "motherName"
  | "address"

type DocumentField = "profilePhoto" | "nidFront" | "nidBack"

type FormErrorKey = DetailField | DocumentField | "confirmed"

type DocumentValue = {
  key: string | null
  url: string | null
}

type OwnershipFormValues = {
  profilePhoto: DocumentValue
  nidFront: DocumentValue
  nidBack: DocumentValue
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
  profilePhoto: "ownership-profile-photo-upload",
  nidFront: "ownership-nid-front-upload",
  nidBack: "ownership-nid-back-upload",
  fullName: "ownership-full-name",
  nidNumber: "ownership-nid-number",
  dateOfBirth: "ownership-date-of-birth",
  fatherOrHusbandName: "ownership-father-name",
  motherName: "ownership-mother-name",
  address: "ownership-address",
  confirmed: "ownership-confirm",
}

const ERROR_FIELD_ORDER: readonly FormErrorKey[] = [
  "profilePhoto",
  "nidFront",
  "nidBack",
  "fullName",
  "nidNumber",
  "dateOfBirth",
  "address",
  "confirmed",
]

const EMPTY_FORM: OwnershipFormValues = {
  profilePhoto: { key: null, url: null },
  nidFront: { key: null, url: null },
  nidBack: { key: null, url: null },
  fullName: "",
  nidNumber: "",
  dateOfBirth: "",
  fatherOrHusbandName: "",
  motherName: "",
  address: "",
}

const FLAT_DIALOG_PANEL =
  "flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-md border border-(--border-light) bg-(--bg-surface)"

function toFormValues(record: ShopOwnershipRecord | null): OwnershipFormValues {
  if (!record) return EMPTY_FORM
  return {
    profilePhoto: {
      key: record.profilePhotoFileKey,
      url: record.profilePhotoUrl,
    },
    nidFront: {
      key: record.nidFrontFileKey,
      url: record.nidFrontUrl,
    },
    nidBack: {
      key: record.nidBackFileKey,
      url: record.nidBackUrl,
    },
    fullName: record.fullName ?? "",
    nidNumber: record.nidNumber ?? "",
    dateOfBirth: record.dateOfBirth ?? "",
    fatherOrHusbandName: record.fatherOrHusbandName ?? "",
    motherName: record.motherName ?? "",
    address: record.address ?? "",
  }
}

function validateOwnershipForm(
  values: OwnershipFormValues,
  confirmed: boolean
): FormErrors {
  const errors: FormErrors = {}

  if (!values.profilePhoto.key) {
    errors.profilePhoto = "Owner profile photo is required."
  }
  if (!values.nidFront.key) {
    errors.nidFront = "NID front side image is required."
  }
  if (!values.nidBack.key) {
    errors.nidBack = "NID back side image is required."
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

function mapServerFieldErrors(
  fieldErrors: Record<string, string> | undefined
): FormErrors {
  if (!fieldErrors) return {}
  const mapped: FormErrors = {}
  for (const [field, message] of Object.entries(fieldErrors)) {
    if (field === "profilePhotoKey") mapped.profilePhoto = message
    else if (field === "nidFrontKey") mapped.nidFront = message
    else if (field === "nidBackKey") mapped.nidBack = message
    else if (
      field === "fullName" ||
      field === "nidNumber" ||
      field === "dateOfBirth" ||
      field === "fatherOrHusbandName" ||
      field === "motherName" ||
      field === "address" ||
      field === "confirmed"
    ) {
      mapped[field] = message
    }
  }
  return mapped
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
  uploading: boolean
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
  uploading,
  error,
  onFile,
  onRemove,
  onZoom,
}: DocumentUploadCardProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const isBusy = disabled || uploading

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
            disabled={isBusy}
            className="flex size-full flex-col items-center justify-center gap-1 text-(--text-muted) transition-colors hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-60"
            aria-label={`Upload ${imageAlt}`}
          >
            {uploading ? (
              <Loader2 className="size-5 animate-spin" aria-hidden="true" />
            ) : (
              <ImagePlus className="size-5" aria-hidden="true" />
            )}
            <span className="text-xs font-medium">
              {uploading ? "Uploading..." : "Click to upload"}
            </span>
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
        disabled={isBusy}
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
          disabled={isBusy}
          className="inline-flex h-7 items-center gap-1 rounded-md border border-(--border-light) bg-(--bg-surface) px-2 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
        >
          {uploading ? (
            <Loader2 className="size-3 animate-spin" aria-hidden="true" />
          ) : (
            <Upload className="size-3" aria-hidden="true" />
          )}
          {uploading ? "Uploading..." : imageUrl ? "Replace" : "Upload"}
        </button>
        {imageUrl ? (
          <button
            type="button"
            onClick={onRemove}
            disabled={isBusy}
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

type OwnershipPageProps = {
  embedded?: boolean
}

export default function OwnershipPage({ embedded = false }: OwnershipPageProps = {}) {
  const ownershipQuery = useShopOwnershipQuery()

  if (ownershipQuery.isLoading) {
    if (embedded) {
      return (
        <SettingsLayout activeTab="ownership" isLoading>
          <div />
        </SettingsLayout>
      )
    }
    return (
      <div className="min-w-0 space-y-4 bg-(--bg-app) p-4 sm:p-6">
        <LoadingState className="py-16 text-sm text-(--text-muted)">
          Loading ownership details...
        </LoadingState>
      </div>
    )
  }

  if (ownershipQuery.isError) {
    if (embedded) {
      return (
        <SettingsLayout activeTab="ownership">
          <ErrorState
            message={getErrorMessage(ownershipQuery.error, "Could not load ownership details.")}
            onRetry={() => void ownershipQuery.refetch()}
            retryLabel="Retry"
            className="rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/40 px-4 py-3"
            messageClassName="text-sm text-(--status-cancelled-text)"
            buttonClassName="mt-2 inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
          />
        </SettingsLayout>
      )
    }
    return (
      <div className="min-w-0 space-y-4 bg-(--bg-app) p-4 sm:p-6">
        <ErrorState
          message={getErrorMessage(ownershipQuery.error, "Could not load ownership details.")}
          onRetry={() => void ownershipQuery.refetch()}
          retryLabel="Retry"
          className="rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/40 px-4 py-3"
          messageClassName="text-sm text-(--status-cancelled-text)"
          buttonClassName="mt-2 inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
        />
      </div>
    )
  }

  const record = ownershipQuery.data ?? null
  const recordKey = record
    ? `${record.id ?? "new"}:${record.status}:${record.updatedAt ?? ""}:${record.reviewedAt ?? ""}`
    : "new"

  return <OwnershipWorkflow key={recordKey} record={record} embedded={embedded} />
}

type OwnershipWorkflowProps = {
  record: ShopOwnershipRecord | null
  embedded: boolean
}

function OwnershipWorkflow({ record, embedded }: OwnershipWorkflowProps) {
  const submitMutation = useSubmitOwnershipMutation()
  const extractMutation = useExtractOwnershipNidMutation()
  const uploadMutation = useUploadOwnershipDocumentMutation()

  const status: OwnershipStatus = record?.status ?? "unverified"
  const statusMeta = STATUS_META[status]
  const locked = status === "pending" || status === "verified"

  const [form, setForm] = useState<OwnershipFormValues>(() => toFormValues(record))
  const [confirmed, setConfirmed] = useState(false)
  const [autoFilled, setAutoFilled] = useState<DetailField[]>([])
  const [errors, setErrors] = useState<FormErrors>({})
  const [fileErrors, setFileErrors] = useState<FileErrors>({})
  const [uploading, setUploading] = useState<Record<DocumentField, boolean>>({
    profilePhoto: false,
    nidFront: false,
    nidBack: false,
  })
  const [notice, setNotice] = useState<Notice | null>(null)
  const [dismissedBannerKey, setDismissedBannerKey] = useState<string | null>(null)
  const [zoomTarget, setZoomTarget] = useState<ZoomTarget | null>(null)

  const canExtract = Boolean(form.nidFront.key || form.nidBack.key)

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

  async function handleDocumentFile(key: DocumentField, file: File | null) {
    clearError(key)
    clearFileError(key)
    if (!file || locked) return

    const validation = validateImageFile(file)
    if (validation) {
      setFileErrors((prev) => ({ ...prev, [key]: validation }))
      return
    }

    setUploading((prev) => ({ ...prev, [key]: true }))
    try {
      const result = await uploadMutation.mutateAsync(file)
      setForm((prev) => ({
        ...prev,
        [key]: { key: result.key, url: result.url },
      }))
    } catch (error) {
      setFileErrors((prev) => ({
        ...prev,
        [key]: getErrorMessage(error, "Could not upload document. Try again."),
      }))
    } finally {
      setUploading((prev) => ({ ...prev, [key]: false }))
    }
  }

  function handleRemoveDocument(key: DocumentField) {
    if (locked || uploading[key]) return
    setForm((prev) => ({ ...prev, [key]: { key: null, url: null } }))
    clearError(key)
    clearFileError(key)
    if (zoomTarget?.url && key === "profilePhoto" && form.profilePhoto.url === zoomTarget.url) {
      setZoomTarget(null)
    }
    if (zoomTarget?.url && key === "nidFront" && form.nidFront.url === zoomTarget.url) {
      setZoomTarget(null)
    }
    if (zoomTarget?.url && key === "nidBack" && form.nidBack.url === zoomTarget.url) {
      setZoomTarget(null)
    }
  }

  async function handleAutoExtract() {
    if (locked || extractMutation.isPending || !canExtract) return
    setNotice(null)

    try {
      const details = await extractMutation.mutateAsync({
        nidFrontKey: form.nidFront.key,
        nidBackKey: form.nidBack.key,
      })

      const filled: DetailField[] = []
      setForm((prev) => {
        const next = { ...prev }
        if (details.fullName) {
          next.fullName = details.fullName
          filled.push("fullName")
        }
        if (details.nidNumber) {
          next.nidNumber = details.nidNumber
          filled.push("nidNumber")
        }
        if (details.dateOfBirth) {
          next.dateOfBirth = details.dateOfBirth
          filled.push("dateOfBirth")
        }
        return next
      })

      setAutoFilled(filled)
      setErrors((prev) => {
        const next = { ...prev }
        for (const key of filled) delete next[key]
        return next
      })

      if (filled.length > 0) {
        setNotice({
          tone: "success",
          message:
            "OCR completed. Verify or edit extracted details before submitting.",
        })
      } else {
        setNotice({
          tone: "error",
          message:
            "Could not read clear English text from the uploaded NID. Please enter details manually.",
        })
      }
    } catch (error) {
      setNotice({
        tone: "error",
        message: getErrorMessage(error, "Could not extract NID details. Please enter details manually."),
      })
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (locked || submitMutation.isPending) return
    setNotice(null)

    const nextErrors = validateOwnershipForm(form, confirmed)
    setErrors(nextErrors)

    const firstErrorKey = ERROR_FIELD_ORDER.find((key) => nextErrors[key])
    if (firstErrorKey) {
      setNotice({
        tone: "error",
        message: "Please fix the highlighted fields before submitting.",
      })
      document.getElementById(FIELD_IDS[firstErrorKey])?.focus()
      return
    }

    const profilePhotoKey = form.profilePhoto.key
    const nidFrontKey = form.nidFront.key
    const nidBackKey = form.nidBack.key
    if (!profilePhotoKey || !nidFrontKey || !nidBackKey) return

    try {
      await submitMutation.mutateAsync({
        profilePhotoKey,
        nidFrontKey,
        nidBackKey,
        fullName: form.fullName.trim(),
        nidNumber: form.nidNumber.trim(),
        dateOfBirth: form.dateOfBirth,
        fatherOrHusbandName: form.fatherOrHusbandName.trim() || null,
        motherName: form.motherName.trim() || null,
        address: form.address.trim(),
        confirmed: true,
      })
      setNotice({
        tone: "success",
        message:
          "Ownership documents submitted. Super Admin review is now pending.",
      })
    } catch (error) {
      if (error instanceof ApiError && error.fieldErrors) {
        const mapped = mapServerFieldErrors(error.fieldErrors)
        if (Object.keys(mapped).length > 0) {
          setErrors((prev) => ({ ...prev, ...mapped }))
          const firstMapped = ERROR_FIELD_ORDER.find((key) => mapped[key])
          if (firstMapped) {
            document.getElementById(FIELD_IDS[firstMapped])?.focus()
          }
        }
      }
      setNotice({
        tone: "error",
        message: getErrorMessage(error, "Could not submit ownership details."),
      })
    }
  }

  const bannerKey = `${status}:${record?.reviewedAt ?? ""}:${record?.adminNote ?? ""}`
  const showBanner = status !== "unverified" && dismissedBannerKey !== bannerKey

  const content = (
    <>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            {embedded ? (
              <h2 className="text-base font-semibold text-(--text-primary)">
                Ownership verification
              </h2>
            ) : (
              <h1 className="text-xl font-bold text-(--text-primary)">
                Shop Ownership Verification
              </h1>
            )}
            <StatusBadge
              variant={statusMeta.variant}
              label={statusMeta.label}
              ariaLive="polite"
            />
          </div>
          <p className="mt-0.5 text-sm text-(--text-muted)">
            Upload your owner photo and NID, extract the details, and submit
            them for Super Admin verification.
          </p>
        </div>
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
        />
      ) : null}

      {notice ? (
        <InlineNotice
          message={notice.message}
          variant={notice.tone}
          ariaLive={notice.tone === "error" ? "assertive" : "polite"}
          dismissLabel="Dismiss notification"
          onDismiss={() => setNotice(null)}
          className={
            notice.tone === "error"
              ? "flex items-center justify-between gap-3 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-4 py-2.5 text-sm text-(--status-cancelled-text)"
              : "flex items-center justify-between gap-3 rounded-md border border-(--status-delivered-bg) bg-(--status-delivered-bg)/50 px-4 py-2.5 text-sm text-(--status-delivered-text)"
          }
          dismissClassName="rounded p-1 text-xs font-medium transition-colors hover:bg-black/5"
        />
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-5" aria-label="Identity documents">
          <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-(--text-primary)">
                Identity Documents
              </h2>
              <span className="text-xs text-(--text-muted)">3 required</span>
            </div>

            <div className="mt-3 space-y-3">
              <DocumentUploadCard
                label="NID Card (Front Side)"
                imageUrl={form.nidFront.url}
                imageAlt="NID card front side"
                hint="Landscape"
                aspectClassName="aspect-[1.6/1] w-full"
                objectFitClassName="object-contain"
                uploadButtonId={FIELD_IDS.nidFront}
                disabled={locked}
                uploading={uploading.nidFront}
                error={fileErrors.nidFront ?? errors.nidFront}
                onFile={(file) => void handleDocumentFile("nidFront", file)}
                onRemove={() => handleRemoveDocument("nidFront")}
                onZoom={setZoomTarget}
              />

              <DocumentUploadCard
                label="NID Card (Back Side)"
                imageUrl={form.nidBack.url}
                imageAlt="NID card back side"
                hint="Landscape"
                aspectClassName="aspect-[1.6/1] w-full"
                objectFitClassName="object-contain"
                uploadButtonId={FIELD_IDS.nidBack}
                disabled={locked}
                uploading={uploading.nidBack}
                error={fileErrors.nidBack ?? errors.nidBack}
                onFile={(file) => void handleDocumentFile("nidBack", file)}
                onRemove={() => handleRemoveDocument("nidBack")}
                onZoom={setZoomTarget}
              />
              <DocumentUploadCard
                label="Owner Profile Photo"
                imageUrl={form.profilePhoto.url}
                imageAlt="Owner profile photo"
                hint="Square"
                aspectClassName="aspect-square w-full"
                objectFitClassName="object-cover"
                uploadButtonId={FIELD_IDS.profilePhoto}
                disabled={locked}
                uploading={uploading.profilePhoto}
                error={fileErrors.profilePhoto ?? errors.profilePhoto}
                onFile={(file) => void handleDocumentFile("profilePhoto", file)}
                onRemove={() => handleRemoveDocument("profilePhoto")}
                onZoom={setZoomTarget}
              />
            </div>

            <div className="mt-4 border-t border-(--border-light) pt-3">
              <button
                type="button"
                onClick={() => void handleAutoExtract()}
                disabled={!canExtract || extractMutation.isPending || locked}
                className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
              >
                {extractMutation.isPending ? (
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
                {extractMutation.isPending
                  ? "Extracting NID details…"
                  : "Auto-Extract from NID"}
              </button>
              <p className="mt-1.5 text-xs leading-relaxed text-(--text-muted)">
                {canExtract
                  ? "OCR reads the uploaded NID and fills English fields. Review every field before submitting."
                  : "Upload the NID front or back side to enable auto-extract."}
              </p>
            </div>
          </div>
        </section>

        <section className="lg:col-span-7" aria-label="Owner details form">
          <form
            onSubmit={(event) => {
              void handleSubmit(event)
            }}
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
                onChange={(event) => updateDetail("fullName", event.target.value)}
                placeholder="As printed on the NID card"
                maxLength={120}
                autoComplete="name"
                error={errors.fullName}
                rightSlot={
                  autoFilled.includes("fullName") ? <AutoFilledBadge /> : undefined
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
                  autoFilled.includes("nidNumber") ? <AutoFilledBadge /> : undefined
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
                  autoFilled.includes("dateOfBirth") ? <AutoFilledBadge /> : undefined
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
              />

              <FormField
                id={FIELD_IDS.motherName}
                name="motherName"
                label="Mother's Name"
                value={form.motherName}
                onChange={(event) => updateDetail("motherName", event.target.value)}
                placeholder="Optional"
                maxLength={120}
                error={errors.motherName}
              />

              <FormTextarea
                id={FIELD_IDS.address}
                name="address"
                label="Present / NID Address"
                required
                rows={3}
                value={form.address}
                onChange={(event) => updateDetail("address", event.target.value)}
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
                  : "Review all details before submitting."}
              </p>
              <button
                type="submit"
                disabled={locked || submitMutation.isPending}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-(--primary) px-3 text-xs font-medium text-white transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
              >
                {locked ? (
                  <Lock className="size-3.5" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                )}
                {submitMutation.isPending
                  ? "Submitting..."
                  : locked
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
    </>
  )

  if (embedded) {
    return (
      <SettingsLayout
        activeTab="ownership"
        headerRight={
          <StatusBadge
            variant={statusMeta.variant}
            label={statusMeta.label}
            ariaLive="polite"
          />
        }
      >
        {content}
      </SettingsLayout>
    )
  }

  return (
    <div className="min-w-0 space-y-4 bg-(--bg-app) p-4 sm:p-6">
      {content}
    </div>
  )
}
