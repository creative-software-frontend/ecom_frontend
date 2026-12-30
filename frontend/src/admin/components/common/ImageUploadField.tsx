import {
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react"
import { ImagePlus, Loader2 } from "lucide-react"
import { FieldError } from "../settings/SettingsField"
import { InlineNotice } from "./InlineNotice"
import { uploadImage, type UploadFolder } from "../../api/uploadApi"
import { IMAGE_ACCEPT_ATTRIBUTE, validateImageFile } from "../../lib/imageUpload"

type ImageUploadFieldProps = {
  value: string | null | undefined
  onChange: (url: string | null) => void
  folder: UploadFolder
  label?: string
  hint?: string
  aspect?: "square" | "banner"
  error?: string
  disabled?: boolean
}

function isFileDrag(event: DragEvent<HTMLElement>): boolean {
  return event.dataTransfer.types.includes("Files")
}

function isOutside(event: DragEvent<HTMLElement>): boolean {
  return !(
    event.relatedTarget instanceof Node &&
    event.currentTarget.contains(event.relatedTarget)
  )
}

/** Single local image uploader — no URL input, previews the saved path. */
export function ImageUploadField({
  value,
  onChange,
  folder,
  label,
  hint,
  aspect = "square",
  error,
  disabled = false,
}: ImageUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const inputId = useId()
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)

  async function handleFile(file: File) {
    if (disabled || uploading) return

    const validationMessage = validateImageFile(file)
    if (validationMessage) {
      setUploadError(validationMessage)
      return
    }

    setUploadError(null)
    setUploading(true)
    try {
      const result = await uploadImage(file, folder)
      onChange(result.url)
    } catch (uploadFailure: unknown) {
      setUploadError(
        uploadFailure instanceof Error
          ? uploadFailure.message
          : "Upload failed. Please try again."
      )
    } finally {
      setUploading(false)
    }
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    // Allow picking the same file again after a replace or failed upload.
    event.target.value = ""
    if (file) void handleFile(file)
  }

  const dragHandlers = {
    onDragEnter: (event: DragEvent<HTMLElement>) => {
      if (disabled || uploading || !isFileDrag(event)) return
      event.preventDefault()
      setIsDragging(true)
    },
    onDragOver: (event: DragEvent<HTMLElement>) => {
      if (disabled || uploading || !isFileDrag(event)) return
      event.preventDefault()
      event.dataTransfer.dropEffect = "copy"
    },
    onDragLeave: (event: DragEvent<HTMLElement>) => {
      if (isOutside(event)) setIsDragging(false)
    },
    onDrop: (event: DragEvent<HTMLElement>) => {
      if (!isFileDrag(event)) return
      event.preventDefault()
      setIsDragging(false)
      const file = event.dataTransfer.files[0]
      if (file) void handleFile(file)
    },
  }

  return (
    <div>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={IMAGE_ACCEPT_ATTRIBUTE}
        className="sr-only"
        disabled={disabled || uploading}
        onChange={handleChange}
      />
      {label && (
        <label
          htmlFor={inputId}
          className="mb-1.5 block text-xs font-semibold text-(--text-primary)"
        >
          {label}
        </label>
      )}
      {value ? (
        <div
          {...dragHandlers}
          className={`overflow-hidden rounded-lg border bg-(--bg-app) transition-colors ${
            isDragging
              ? "border-(--primary) bg-(--primary-soft)/30 ring-2 ring-(--primary)/25"
              : "border-(--border-light)"
          }`}
        >
          <div className="relative">
            <img
              src={value}
              alt={label ? `${label} preview` : "Image preview"}
              draggable={false}
              className={
                aspect === "square"
                  ? "h-40 w-full object-contain p-1"
                  : "aspect-8/3 w-full object-cover"
              }
            />
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-(--border-light) bg-(--bg-surface) px-3 py-2">
            <span className="min-w-0 flex-1 truncate text-xs text-(--text-muted)">
              {hint ?? "Image uploaded"}
            </span>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                disabled={disabled || uploading}
                onClick={() => inputRef.current?.click()}
                className="inline-flex h-7 items-center whitespace-nowrap rounded px-2 text-xs font-medium text-(--primary) transition-colors hover:bg-(--primary-soft) disabled:opacity-50"
              >
                Replace
              </button>
              <button
                type="button"
                disabled={disabled || uploading}
                onClick={() => {
                  onChange(null)
                  setUploadError(null)
                }}
                className="inline-flex h-7 items-center whitespace-nowrap rounded px-2 text-xs font-medium text-(--status-cancelled-text) transition-colors hover:bg-(--status-cancelled-bg) disabled:opacity-50"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      ) : (
        <label
          htmlFor={inputId}
          {...dragHandlers}
          className={`group flex min-h-40 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-5 text-center transition-colors ${
            isDragging
              ? "border-(--primary) bg-(--primary-soft)/30"
              : "border-(--border-light) bg-(--bg-app) hover:border-(--primary) hover:bg-(--primary-soft)/30"
          } ${disabled || uploading ? "cursor-not-allowed opacity-60" : ""}`}
        >
          <span className="flex size-10 items-center justify-center rounded-full bg-(--primary-soft) text-(--primary) transition-transform group-hover:scale-105">
            {uploading ? (
              <Loader2 className="size-5 animate-spin" />
            ) : (
              <ImagePlus className="size-5" />
            )}
          </span>
          <span className="text-sm font-medium text-(--text-primary)">
            Click or drag &amp; drop image
          </span>
          <span className="text-xs text-(--text-muted)">
            PNG, JPG, WebP · max 5 MB
          </span>
          {hint && (
            <span className="text-xs text-(--text-muted)">{hint}</span>
          )}
        </label>
      )}
      {error && <FieldError>{error}</FieldError>}
      {uploadError && (
        <InlineNotice
          message={uploadError}
          variant="error"
          ariaLive="assertive"
          dismissLabel="Dismiss upload error"
          onDismiss={() => setUploadError(null)}
          className="mt-2 flex items-center justify-between gap-3 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-3 py-2 text-xs text-(--status-cancelled-text)"
        />
      )}
    </div>
  )
}
