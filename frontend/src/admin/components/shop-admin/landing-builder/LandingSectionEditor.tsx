import { Controller, useFieldArray, useWatch, type Control } from "react-hook-form"
import { ArrowLeft, Plus, Trash2 } from "lucide-react"
import { ImageUploadField } from "../../common/ImageUploadField"
import { FormToggle } from "../../settings/SettingsField"
import type { LandingPageFormValues } from "../../../schemas/landingPageSchema"
import type { LandingSectionItem } from "../../../types/landingPages"
import {
  BuilderField,
  SECTION_META,
  cardClass,
  inputClass,
  textareaClass,
  type BuilderFormControls,
} from "./builderUtils"

export type LandingSectionEditorProps = BuilderFormControls & {
  control: Control<LandingPageFormValues>
  section: LandingSectionItem
  onBack: () => void
}

export function LandingSectionEditor({
  control,
  register,
  setValue,
  errors,
  section,
  onBack,
}: LandingSectionEditorProps) {
  const benefitsArray = useFieldArray({ control, name: "config.benefits.items" })
  const whyUsArray = useFieldArray({ control, name: "config.whyUs.items" })
  const reviewsArray = useFieldArray({ control, name: "config.reviews.items" })
  const faqArray = useFieldArray({ control, name: "config.faq.items" })
  const galleryImages = useWatch({ control, name: "config.gallery.images" }) ?? []
  const showCallButton = useWatch({ control, name: "config.contactBar.showCallButton" })
  const showWhatsappButton = useWatch({
    control,
    name: "config.contactBar.showWhatsappButton",
  })

  const meta = SECTION_META[section.type]

  function setGalleryImage(index: number, url: string | null) {
    const next = [...galleryImages]
    next[index] = url
    setValue("config.gallery.images", next, { shouldDirty: true })
  }

  function removeGalleryImage(index: number) {
    setValue(
      "config.gallery.images",
      galleryImages.filter((_, itemIndex) => itemIndex !== index),
      { shouldDirty: true }
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
        >
          <ArrowLeft className="size-3.5" />
          Back to Layers
        </button>
        <span className="text-xs font-medium text-(--text-muted)">{meta.label}</span>
      </div>

      <div className={`${cardClass} p-4`}>
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-(--text-primary)">{meta.label}</h3>
          <p className="mt-1 text-xs text-(--text-muted)">{meta.description}</p>
        </div>

        {section.type === "hero" ? (
          <div className="space-y-3">
            <BuilderField label="Badge" error={errors.config?.hero?.badge?.message}>
              <input
                className={inputClass}
                {...register("config.hero.badge")}
                placeholder="১০০% অরিজিনাল"
              />
            </BuilderField>
            <BuilderField label="Headline" error={errors.config?.hero?.headline?.message}>
              <input
                className={inputClass}
                {...register("config.hero.headline")}
                placeholder="Leave empty to use the first product name"
              />
            </BuilderField>
            <BuilderField label="Subheadline" error={errors.config?.hero?.subheadline?.message}>
              <textarea
                className={textareaClass}
                {...register("config.hero.subheadline")}
                placeholder="Leave empty to use the product short description"
              />
            </BuilderField>
            <BuilderField label="CTA Button Text" error={errors.config?.hero?.ctaText?.message}>
              <input
                className={inputClass}
                {...register("config.hero.ctaText")}
                placeholder="অর্ডার করুন"
              />
            </BuilderField>
            <Controller
              control={control}
              name="config.hero.heroImageUrl"
              render={({ field }) => (
                <ImageUploadField
                  label="Hero Image"
                  value={field.value}
                  onChange={(url) => field.onChange(url)}
                  folder="landing"
                  aspect="banner"
                  hint="Optional. Falls back to the first product image."
                  error={errors.config?.hero?.heroImageUrl?.message}
                />
              )}
            />
          </div>
        ) : null}

        {section.type === "benefits" ? (
          <div className="space-y-3">
            <BuilderField label="Section Title" error={errors.config?.benefits?.title?.message}>
              <input className={inputClass} {...register("config.benefits.title")} />
            </BuilderField>
            {benefitsArray.fields.map((item, index) => (
              <div
                key={item.id}
                className="rounded-md border border-(--border-light) bg-(--bg-app) p-3"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-(--text-primary)">
                    Benefit {index + 1}
                  </p>
                  <button
                    type="button"
                    onClick={() => benefitsArray.remove(index)}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs text-(--status-cancelled-text) hover:bg-(--status-cancelled-bg)/40"
                  >
                    <Trash2 className="size-3.5" /> Remove
                  </button>
                </div>
                <div className="space-y-2">
                  <BuilderField
                    label="Title"
                    required
                    error={errors.config?.benefits?.items?.[index]?.title?.message}
                  >
                    <input
                      className={inputClass}
                      {...register(`config.benefits.items.${index}.title`)}
                    />
                  </BuilderField>
                  <BuilderField
                    label="Description"
                    error={errors.config?.benefits?.items?.[index]?.description?.message}
                  >
                    <input
                      className={inputClass}
                      {...register(`config.benefits.items.${index}.description`)}
                    />
                  </BuilderField>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => benefitsArray.append({ title: "", description: "" })}
              disabled={benefitsArray.fields.length >= 8}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:opacity-50"
            >
              <Plus className="size-3.5" /> Add benefit
            </button>
          </div>
        ) : null}

        {section.type === "why_us" ? (
          <div className="space-y-3">
            <BuilderField label="Section Title" error={errors.config?.whyUs?.title?.message}>
              <input className={inputClass} {...register("config.whyUs.title")} />
            </BuilderField>
            {whyUsArray.fields.map((item, index) => (
              <div
                key={item.id}
                className="rounded-md border border-(--border-light) bg-(--bg-app) p-3"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-(--text-primary)">
                    Why Us {index + 1}
                  </p>
                  <button
                    type="button"
                    onClick={() => whyUsArray.remove(index)}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs text-(--status-cancelled-text) hover:bg-(--status-cancelled-bg)/40"
                  >
                    <Trash2 className="size-3.5" /> Remove
                  </button>
                </div>
                <div className="space-y-2">
                  <BuilderField
                    label="Title"
                    required
                    error={errors.config?.whyUs?.items?.[index]?.title?.message}
                  >
                    <input
                      className={inputClass}
                      {...register(`config.whyUs.items.${index}.title`)}
                    />
                  </BuilderField>
                  <BuilderField
                    label="Description"
                    error={errors.config?.whyUs?.items?.[index]?.description?.message}
                  >
                    <input
                      className={inputClass}
                      {...register(`config.whyUs.items.${index}.description`)}
                    />
                  </BuilderField>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => whyUsArray.append({ title: "", description: "" })}
              disabled={whyUsArray.fields.length >= 8}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:opacity-50"
            >
              <Plus className="size-3.5" /> Add why-us point
            </button>
          </div>
        ) : null}

        {section.type === "gallery" ? (
          <div className="space-y-3">
            <BuilderField label="Section Title" error={errors.config?.gallery?.title?.message}>
              <input className={inputClass} {...register("config.gallery.title")} />
            </BuilderField>
            <p className="text-xs text-(--text-muted)">
              {galleryImages.length}/8 images. Falls back to bound product images when empty.
            </p>
            {galleryImages.map((_, index) => (
              <div
                key={`gallery-${index}`}
                className="rounded-md border border-(--border-light) bg-(--bg-app) p-3"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-(--text-primary)">
                    Image {index + 1}
                  </p>
                  <button
                    type="button"
                    onClick={() => removeGalleryImage(index)}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs text-(--status-cancelled-text) hover:bg-(--status-cancelled-bg)/40"
                  >
                    <Trash2 className="size-3.5" /> Remove
                  </button>
                </div>
                <Controller
                  control={control}
                  name={`config.gallery.images.${index}`}
                  render={({ field }) => (
                    <ImageUploadField
                      label={`Gallery image ${index + 1}`}
                      value={field.value}
                      onChange={(url) => setGalleryImage(index, url)}
                      folder="landing"
                      aspect="square"
                    />
                  )}
                />
              </div>
            ))}
            {errors.config?.gallery?.images?.message ? (
              <p className="text-xs font-medium text-(--status-cancelled-text)">
                {errors.config.gallery.images.message}
              </p>
            ) : null}
            <button
              type="button"
              onClick={() =>
                setValue("config.gallery.images", [...galleryImages, null], {
                  shouldDirty: true,
                })
              }
              disabled={galleryImages.length >= 8}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:opacity-50"
            >
              <Plus className="size-3.5" /> Add gallery image
            </button>
          </div>
        ) : null}

        {section.type === "reviews" ? (
          <div className="space-y-3">
            <BuilderField label="Section Title" error={errors.config?.reviews?.title?.message}>
              <input className={inputClass} {...register("config.reviews.title")} />
            </BuilderField>
            {reviewsArray.fields.map((item, index) => (
              <div
                key={item.id}
                className="rounded-md border border-(--border-light) bg-(--bg-app) p-3"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-(--text-primary)">
                    Review {index + 1}
                  </p>
                  <button
                    type="button"
                    onClick={() => reviewsArray.remove(index)}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs text-(--status-cancelled-text) hover:bg-(--status-cancelled-bg)/40"
                  >
                    <Trash2 className="size-3.5" /> Remove
                  </button>
                </div>
                <div className="space-y-2">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <BuilderField
                      label="Name"
                      required
                      error={errors.config?.reviews?.items?.[index]?.name?.message}
                    >
                      <input
                        className={inputClass}
                        {...register(`config.reviews.items.${index}.name`)}
                      />
                    </BuilderField>
                    <BuilderField
                      label="Location"
                      error={errors.config?.reviews?.items?.[index]?.location?.message}
                    >
                      <input
                        className={inputClass}
                        {...register(`config.reviews.items.${index}.location`)}
                      />
                    </BuilderField>
                  </div>
                  <BuilderField
                    label="Rating"
                    error={errors.config?.reviews?.items?.[index]?.rating?.message}
                  >
                    <select
                      className={inputClass}
                      {...register(`config.reviews.items.${index}.rating`, {
                        valueAsNumber: true,
                      })}
                    >
                      {[5, 4, 3, 2, 1].map((rating) => (
                        <option key={rating} value={rating}>
                          {rating} stars
                        </option>
                      ))}
                    </select>
                  </BuilderField>
                  <BuilderField
                    label="Comment"
                    required
                    error={errors.config?.reviews?.items?.[index]?.comment?.message}
                  >
                    <textarea
                      className={textareaClass}
                      {...register(`config.reviews.items.${index}.comment`)}
                    />
                  </BuilderField>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                reviewsArray.append({ name: "", location: "", rating: 5, comment: "" })
              }
              disabled={reviewsArray.fields.length >= 10}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:opacity-50"
            >
              <Plus className="size-3.5" /> Add review
            </button>
          </div>
        ) : null}

        {section.type === "faq" ? (
          <div className="space-y-3">
            <BuilderField label="Section Title" error={errors.config?.faq?.title?.message}>
              <input className={inputClass} {...register("config.faq.title")} />
            </BuilderField>
            {faqArray.fields.map((item, index) => (
              <div
                key={item.id}
                className="rounded-md border border-(--border-light) bg-(--bg-app) p-3"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-(--text-primary)">
                    FAQ {index + 1}
                  </p>
                  <button
                    type="button"
                    onClick={() => faqArray.remove(index)}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs text-(--status-cancelled-text) hover:bg-(--status-cancelled-bg)/40"
                  >
                    <Trash2 className="size-3.5" /> Remove
                  </button>
                </div>
                <div className="space-y-2">
                  <BuilderField
                    label="Question"
                    required
                    error={errors.config?.faq?.items?.[index]?.question?.message}
                  >
                    <input
                      className={inputClass}
                      {...register(`config.faq.items.${index}.question`)}
                    />
                  </BuilderField>
                  <BuilderField
                    label="Answer"
                    required
                    error={errors.config?.faq?.items?.[index]?.answer?.message}
                  >
                    <textarea
                      className={textareaClass}
                      {...register(`config.faq.items.${index}.answer`)}
                    />
                  </BuilderField>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => faqArray.append({ question: "", answer: "" })}
              disabled={faqArray.fields.length >= 10}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:opacity-50"
            >
              <Plus className="size-3.5" /> Add FAQ
            </button>
          </div>
        ) : null}

        {section.type === "order_form" ? (
          <div className="space-y-3">
            <BuilderField
              label="Order Section Title"
              error={errors.config?.orderSection?.title?.message}
            >
              <input
                className={inputClass}
                {...register("config.orderSection.title")}
                placeholder="Leave empty to use the default title"
              />
            </BuilderField>
            <BuilderField
              label="Order Section Subtitle"
              error={errors.config?.orderSection?.subtitle?.message}
            >
              <textarea
                className={textareaClass}
                {...register("config.orderSection.subtitle")}
                placeholder="Leave empty to use the default subtitle"
              />
            </BuilderField>
            <BuilderField
              label="Order Note"
              error={errors.config?.orderSection?.orderNote?.message}
            >
              <textarea
                className={textareaClass}
                {...register("config.orderSection.orderNote")}
                placeholder="Optional note shown above the form"
              />
            </BuilderField>
            <BuilderField
              label="CTA Label"
              error={errors.config?.orderSection?.ctaLabel?.message}
            >
              <input
                className={inputClass}
                {...register("config.orderSection.ctaLabel")}
                placeholder="অর্ডার নিশ্চিত করুন"
              />
            </BuilderField>
            <div className="space-y-2 pt-1">
              <div className="flex items-start justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2.5">
                <div>
                  <p className="text-xs font-semibold text-(--text-primary)">Show Call button</p>
                  <p className="mt-0.5 text-xs text-(--text-muted)">
                    Display a phone CTA in the top bar and sticky bar.
                  </p>
                </div>
                <FormToggle
                  aria-label="Show Call button"
                  checked={Boolean(showCallButton)}
                  onChange={(next) =>
                    setValue("config.contactBar.showCallButton", next, {
                      shouldDirty: true,
                    })
                  }
                />
              </div>
              <div className="flex items-start justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-2.5">
                <div>
                  <p className="text-xs font-semibold text-(--text-primary)">
                    Show WhatsApp button
                  </p>
                  <p className="mt-0.5 text-xs text-(--text-muted)">
                    Display a WhatsApp CTA in the top bar.
                  </p>
                </div>
                <FormToggle
                  aria-label="Show WhatsApp button"
                  checked={Boolean(showWhatsappButton)}
                  onChange={(next) =>
                    setValue("config.contactBar.showWhatsappButton", next, {
                      shouldDirty: true,
                    })
                  }
                />
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
