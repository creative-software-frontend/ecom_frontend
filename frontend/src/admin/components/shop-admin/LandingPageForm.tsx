import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router"
import { useForm, type FieldPath, type Resolver } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useQuery } from "@tanstack/react-query"
import { ExternalLink, Loader2, Plus, Save } from "lucide-react"
import { ApiError } from "../../api/client"
import { landingPagesApi, landingPageQueryKeys } from "../../api/landingPagesApi"
import { productsApi, productQueryKeys } from "../../api/productsApi"
import { useAuth } from "../../auth/AuthProvider"
import {
  landingPageFormSchema,
  type LandingPageFormValues,
} from "../../schemas/landingPageSchema"
import {
  resolveLandingSections,
  type LandingDesign,
  type LandingPageProductSummary,
  type LandingSectionItem,
  type LandingSectionType,
  type LandingStatus,
  type LandingTemplate,
} from "../../types/landingPages"
import { InlineNotice } from "../common/InlineNotice"
import { StatusBadge } from "../common/StatusBadge"
import {
  LandingDesignPanel,
} from "./landing-builder/LandingDesignPanel"
import {
  LandingLayersPanel,
} from "./landing-builder/LandingLayersPanel"
import { LandingPreviewPane } from "./landing-builder/LandingPreviewPane"
import {
  LandingProductPanel,
} from "./landing-builder/LandingProductPanel"
import { LandingSeoPanel } from "./landing-builder/LandingSeoPanel"
import { LandingSectionEditor } from "./landing-builder/LandingSectionEditor"
import {
  CopyButton,
  cardClass,
  createSectionItem,
  toPreviewProduct,
  type LandingPreviewProduct,
} from "./landing-builder/builderUtils"

export type LandingPageFormProps = {
  mode: "create" | "edit"
  initialValues: LandingPageFormValues
  landingId?: number
  shopId?: number | null
  shopSlug?: string | null
  initialProducts?: LandingPageProductSummary[]
  onSubmit: (values: LandingPageFormValues) => Promise<void>
  isSubmitting: boolean
  submitError: string | null
  onDismissSubmitError: () => void
}

type TopTab = "design" | "products" | "seo"
type LeftMode = "design" | "layers"

function bindServerFieldErrors(
  error: unknown,
  setError: (
    name: FieldPath<LandingPageFormValues>,
    fieldError: { message: string }
  ) => void
): void {
  if (!(error instanceof ApiError) || !error.fieldErrors) return
  for (const [field, message] of Object.entries(error.fieldErrors)) {
    setError(field as FieldPath<LandingPageFormValues>, { message })
  }
}

export function LandingPageForm({
  mode,
  initialValues,
  landingId,
  shopId,
  shopSlug,
  initialProducts = [],
  onSubmit,
  isSubmitting,
  submitError,
  onDismissSubmitError,
}: LandingPageFormProps) {
  const { state } = useAuth()
  const user = state.status === "authenticated" ? state.user : null
  const resolvedShopSlug = shopSlug ?? user?.shop?.slug ?? null

  const [topTab, setTopTab] = useState<TopTab>("design")
  const [leftMode, setLeftMode] = useState<LeftMode>("design")
  const [editingSection, setEditingSection] = useState(false)
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(
    () => resolveLandingSections(initialValues.config)[0]?.id ?? null
  )

  const form = useForm<LandingPageFormValues>({
    resolver: zodResolver(landingPageFormSchema) as Resolver<LandingPageFormValues>,
    defaultValues: initialValues,
    mode: "onBlur",
  })

  const {
    control,
    register,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    reset,
    watch,
    formState: { errors },
  } = form

  useEffect(() => {
    reset(initialValues)
    setSelectedSectionId(resolveLandingSections(initialValues.config)[0]?.id ?? null)
    setEditingSection(false)
  }, [initialValues, reset])

  const values = watch()
  const config = values.config
  const sections = resolveLandingSections(config)
  const productIds = values.productIds ?? []
  const status = values.status
  const template = values.template
  const isPrimary = values.isPrimary

  const productsQuery = useQuery({
    queryKey: productQueryKeys.list(),
    queryFn: ({ signal }) =>
      productsApi.list({ status: "active", limit: 100 }, signal),
    gcTime: 5 * 60 * 1000,
  })

  const landingPagesQuery = useQuery({
    queryKey: landingPageQueryKeys.list(),
    queryFn: ({ signal }) => landingPagesApi.list(signal),
    enabled: mode === "edit",
    gcTime: 5 * 60 * 1000,
  })

  const activeProducts = useMemo(
    () =>
      (productsQuery.data ?? [])
        .filter((product) => product.isActive && !product.isBlocked)
        .slice(0, 100),
    [productsQuery.data]
  )

  const productLookup = useMemo(() => {
    const lookup = new Map<number, LandingPreviewProduct>()
    for (const product of initialProducts) {
      lookup.set(product.id, toPreviewProduct(product))
    }
    for (const product of productsQuery.data ?? []) {
      lookup.set(product.id, toPreviewProduct(product))
    }
    return lookup
  }, [initialProducts, productsQuery.data])

  const selectedProducts = useMemo(
    () =>
      productIds
        .map((id) => productLookup.get(id))
        .filter((product): product is LandingPreviewProduct => product !== undefined),
    [productIds, productLookup]
  )

  function updateSections(next: LandingSectionItem[]) {
    setValue("config.sections", next, { shouldDirty: true })
  }

  function selectSection(sectionId: string) {
    setSelectedSectionId(sectionId)
    setLeftMode("layers")
    setEditingSection(true)
  }

  function moveSection(index: number, direction: -1 | 1) {
    const next = [...sections]
    const target = index + direction
    if (target < 0 || target >= next.length) return
    const [moved] = next.splice(index, 1)
    next.splice(target, 0, moved)
    updateSections(next)
  }

  function toggleSectionVisible(index: number) {
    const next = [...sections]
    const current = next[index]
    if (!current) return
    next[index] = { ...current, visible: !current.visible }
    updateSections(next)
  }

  function removeSection(index: number) {
    const next = sections.filter((_, itemIndex) => itemIndex !== index)
    updateSections(next)
    if (selectedSectionId === sections[index]?.id) {
      setEditingSection(false)
      setSelectedSectionId(next[0]?.id ?? null)
    }
  }

  function addSection(type: LandingSectionType) {
    const created = createSectionItem(type, sections)
    updateSections([...sections, created])
    selectSection(created.id)
  }

  function updateProductIds(ids: number[]) {
    const next = Array.from(new Set(ids)).slice(0, 20)
    setValue("productIds", next, { shouldDirty: true, shouldValidate: true })
    setValue("productId", next[0] ?? null, { shouldDirty: true })
    clearErrors("productIds")
    clearErrors("productId")
  }

  function updateTemplate(next: LandingTemplate) {
    setValue("template", next, { shouldDirty: true })
  }

  function updateAccent(accent: string | null) {
    setValue("config.accentColor", accent, {
      shouldDirty: true,
      shouldValidate: true,
    })
  }

  function updateDesign(patch: Partial<LandingDesign>) {
    setValue(
      "config.design",
      { ...config.design, ...patch },
      { shouldDirty: true }
    )
  }

  function updateStatus(next: LandingStatus) {
    setValue("status", next, { shouldDirty: true, shouldValidate: true })
  }

  function updateIsPrimary(next: boolean) {
    setValue("isPrimary", next, { shouldDirty: true })
  }

  function updateSlug(next: string | null) {
    setValue("slug", next, { shouldDirty: true, shouldValidate: true })
    clearErrors("slug")
  }

  const submitHandler = handleSubmit(
    async (nextValues) => {
      onDismissSubmitError()
      const normalized: LandingPageFormValues = {
        ...nextValues,
        slug: nextValues.slug?.trim() || null,
        productIds: Array.from(new Set(nextValues.productIds)).slice(0, 20),
        productId: nextValues.productIds[0] ?? null,
        config: {
          ...nextValues.config,
          sections: resolveLandingSections(nextValues.config),
        },
      }
      try {
        await onSubmit(normalized)
      } catch (submitFailure) {
        bindServerFieldErrors(submitFailure, (name, fieldError) =>
          setError(name, fieldError)
        )
      }
    },
    (validationErrors) => {
      onDismissSubmitError()
      if (
        validationErrors.title ||
        validationErrors.status ||
        validationErrors.isPrimary ||
        validationErrors.productId ||
        validationErrors.productIds
      ) {
        setTopTab("products")
      } else if (validationErrors.slug || validationErrors.seo) {
        setTopTab("seo")
      } else if (validationErrors.config) {
        setTopTab("design")
        setLeftMode("layers")
        setEditingSection(true)
      }
    }
  )

  const publicPath =
    shopId && resolvedShopSlug && landingId
      ? `/s/${encodeURIComponent(resolvedShopSlug)}/landing/${encodeURIComponent(
          values.slug?.trim() || String(landingId)
        )}`
      : null

  const selectedSection =
    sections.find((section) => section.id === selectedSectionId) ?? null

  const topTabs: Array<{ value: TopTab; label: string }> = [
    { value: "design", label: "Design" },
    { value: "products", label: "Page & Products" },
    { value: "seo", label: "Link & SEO" },
  ]

  return (
    <form onSubmit={(event) => void submitHandler(event)} className="space-y-4">
      {submitError ? (
        <InlineNotice
          variant="error"
          message={submitError}
          onDismiss={onDismissSubmitError}
          dismissLabel="Dismiss error"
          className="flex items-center justify-between gap-3 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/40 px-3 py-2 text-sm text-(--status-cancelled-text)"
        />
      ) : null}

      {/* Top Studio Bar */}
      <div className={`${cardClass} p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-base font-semibold text-(--text-primary)">
                {values.title.trim() || "Untitled Landing Page"}
              </h2>
              <StatusBadge
                variant={status === "published" ? "success" : "warning"}
                label={status === "published" ? "Published" : "Draft"}
              />
              {isPrimary ? (
                <StatusBadge variant="primary" label="Primary" />
              ) : null}
            </div>
            <p className="mt-1 text-xs text-(--text-muted)">
              {landingId ? `#${landingId} • ` : "New page • "}
              {sections.filter((section) => section.visible).length} of{" "}
              {sections.length} sections visible • {productIds.length}{" "}
              {productIds.length === 1 ? "product" : "products"} bound
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex h-9 items-center gap-2 rounded-md bg-(--primary) px-3 text-sm font-medium text-(--primary-foreground) hover:bg-(--primary-hover) disabled:opacity-60"
            >
              {isSubmitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              Save
            </button>
          </div>
        </div>

        {mode === "edit" ? (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-(--border-light) pt-3">
            <span className="mr-1 text-xs font-semibold text-(--text-muted)">
              Switch page:
            </span>
            {landingPagesQuery.isPending ? (
              <span className="text-xs text-(--text-muted)">Loading pages...</span>
            ) : landingPagesQuery.isError ? (
              <span className="text-xs text-(--status-cancelled-text)">
                Could not load pages.
              </span>
            ) : (
              (landingPagesQuery.data?.items ?? []).map((page) => {
                const active = page.id === landingId
                return (
                  <Link
                    key={page.id}
                    to={`/shop/landing-pages/${page.id}/edit`}
                    className={`inline-flex h-7 max-w-52 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium ${
                      active
                        ? "border-(--primary) bg-(--primary-soft) text-(--text-primary)"
                        : "border-(--border-light) bg-(--bg-app) text-(--text-muted) hover:text-(--text-primary)"
                    }`}
                    title={page.title}
                  >
                    <span className="truncate">{page.title}</span>
                  </Link>
                )
              })
            )}
            <Link
              to="/shop/landing-pages/new"
              className="inline-flex h-7 items-center gap-1 rounded-full border border-(--border-light) bg-(--bg-surface) px-2.5 text-xs font-medium text-(--primary) hover:bg-(--bg-surface-hover)"
            >
              <Plus className="size-3.5" />
              New
            </Link>
          </div>
        ) : null}
      </div>

      {/* Top Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-2">
        <div className="inline-flex flex-wrap rounded-md border border-(--border-light) bg-(--bg-app) p-0.5">
          {topTabs.map((tab) => {
            const active = topTab === tab.value
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setTopTab(tab.value)}
                className={`h-8 rounded px-3 text-xs font-medium ${
                  active
                    ? "bg-(--bg-surface) text-(--text-primary) shadow-sm"
                    : "text-(--text-muted) hover:text-(--text-primary)"
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {publicPath && status === "published" ? (
            <>
              <a
                href={publicPath}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 items-center gap-1 rounded-md border border-(--border-light) px-2.5 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
              >
                View Live
                <ExternalLink className="size-3.5" />
              </a>
              <CopyButton
                value={`${window.location.origin}${publicPath}`}
                label="Public landing link"
              />
            </>
          ) : null}
          <Link
            to="/shop/landing-pages"
            className="inline-flex h-8 items-center rounded-md border border-(--border-light) px-2.5 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
          >
            Cancel
          </Link>
        </div>
      </div>

      {topTab === "design" ? (
        <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
          <div className="space-y-3">
            <div className="inline-flex w-full rounded-md border border-(--border-light) bg-(--bg-surface) p-0.5">
              {(
                [
                  { value: "design" as const, label: "Design" },
                  { value: "layers" as const, label: "Layers" },
                ]
              ).map((option) => {
                const active = leftMode === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => {
                      setLeftMode(option.value)
                      if (option.value === "design") setEditingSection(false)
                    }}
                    className={`h-8 flex-1 rounded text-xs font-medium ${
                      active
                        ? "bg-(--bg-app) text-(--text-primary) shadow-sm"
                        : "text-(--text-muted) hover:text-(--text-primary)"
                    }`}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>

            {leftMode === "design" ? (
              <LandingDesignPanel
                template={template}
                accentColor={config.accentColor}
                design={config.design}
                errors={errors.config}
                onTemplateChange={updateTemplate}
                onAccentChange={updateAccent}
                onDesignChange={updateDesign}
              />
            ) : editingSection && selectedSection ? (
              <LandingSectionEditor
                control={control}
                register={register}
                setValue={setValue}
                errors={errors}
                section={selectedSection}
                onBack={() => setEditingSection(false)}
              />
            ) : (
              <LandingLayersPanel
                sections={sections}
                selectedSectionId={selectedSectionId}
                onSelectSection={selectSection}
                onMove={moveSection}
                onToggleVisible={toggleSectionVisible}
                onRemove={removeSection}
                onAdd={addSection}
              />
            )}
          </div>

          <LandingPreviewPane
            title={values.title}
            config={config}
            sections={sections}
            products={selectedProducts}
            selectedSectionId={selectedSectionId}
            onSelectSection={selectSection}
          />
        </div>
      ) : null}

      {topTab === "products" ? (
        <LandingProductPanel
          products={activeProducts}
          isPending={productsQuery.isPending}
          error={productsQuery.error}
          onRetry={() => void productsQuery.refetch()}
          productIds={productIds}
          productLookup={productLookup}
          status={status}
          isPrimary={isPrimary}
          errors={errors}
          register={register}
          onChangeProductIds={updateProductIds}
          onChangeStatus={updateStatus}
          onChangeIsPrimary={updateIsPrimary}
        />
      ) : null}

      {topTab === "seo" ? (
        <LandingSeoPanel
          shopSlug={resolvedShopSlug}
          landingId={landingId}
          title={values.title}
          slug={values.slug ?? null}
          seo={values.seo}
          config={config}
          productIds={productIds}
          errors={errors}
          register={register}
          control={control}
          onSlugChange={updateSlug}
        />
      ) : null}

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-surface) px-4 py-3">
        <p className="text-xs text-(--text-muted)">
          {mode === "create"
            ? "Drafts are safe to save without a product. Publishing requires at least one active product."
            : "Changes go live only for published pages."}
        </p>
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex h-9 items-center gap-2 rounded-md bg-(--primary) px-3 text-sm font-medium text-(--primary-foreground) hover:bg-(--primary-hover) disabled:opacity-60"
        >
          {isSubmitting ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Save className="size-4" />
          )}
          {mode === "create" ? "Create Landing Page" : "Save Landing Page"}
        </button>
      </div>
    </form>
  )
}
