import { useEffect, useId, useRef, useState, type DragEvent } from "react"
import { useQuery } from "@tanstack/react-query"
import { useForm, useFieldArray, Controller, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Link } from "react-router"
import {
  ArrowLeft,
  Tag,
  Hash,
  Layers,
  GripVertical,
  ImagePlus,
  Plus,
  X,
  Loader2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Star,
} from "lucide-react"
import {
  productFormSchema,
  type ProductFormInput,
  type ProductFormValues,
} from "../../schemas/productSchema"
import { SettingsCard } from "../settings/SettingsLayout"
import {
  FormField,
  FormTextarea,
  FormToggle,
  FieldError,
} from "../settings/SettingsField"
import { InlineNotice } from "../common/InlineNotice"
import { ImageUploadField } from "../common/ImageUploadField"
import { uploadImage } from "../../api/uploadApi"
import {
  IMAGE_ACCEPT_ATTRIBUTE,
  validateImageFile,
} from "../../lib/imageUpload"
import type { ShopOption } from "@/admin/types/superAdminProduct"
import { ShopSelectorCard } from "../super-admin/ShopSelectorCard"
import {
  brandQueryKeys,
  brandsApi,
  categoriesApi,
  categoryQueryKeys,
  sectionQueryKeys,
  sectionsApi,
  superCatalogApi,
  superCatalogQueryKeys,
  variantQueryKeys,
  variantsApi,
} from "../../api/catalogApi"
import type {
  CatalogOption,
  CategoryOption,
  SuperCatalogOptions,
  VariantOptionOption,
} from "../../types/catalog"

type CatalogSelectOption = CatalogOption & { isLegacy: boolean }
type CategorySelectOption = CategoryOption & { isLegacy: boolean }

const MAX_PRODUCT_IMAGES = 10
const MAX_GALLERY_IMAGES = MAX_PRODUCT_IMAGES - 1

function isFileDrag(event: DragEvent<HTMLElement>): boolean {
  return event.dataTransfer.types.includes("Files")
}

function isOutsideTarget(event: DragEvent<HTMLElement>): boolean {
  return !(
    event.relatedTarget instanceof Node &&
    event.currentTarget.contains(event.relatedTarget)
  )
}

/**
 * Keep an existing product's text value selectable even when the matching
 * catalog record has since been deleted or deactivated. `id: -1` is only a UI
 * marker; the option's `name` is what the product API stores.
 */
function withLegacyOption(
  options: CatalogOption[],
  legacyName: string | undefined
): CatalogSelectOption[] {
  const merged: CatalogSelectOption[] = options.map((option) => ({
    ...option,
    isLegacy: false,
  }))
  const name = legacyName?.trim()
  if (name && !merged.some((option) => option.name === name)) {
    merged.push({ id: -1, name, slug: name, isLegacy: true })
  }
  return merged
}

/** Same fallback for brands. */
const withLegacyBrand = withLegacyOption

/** Merge shop-defined options with legacy values already saved on a product. */
function withLegacyValues(
  options: string[],
  legacyValues: string[] | undefined
): string[] {
  const merged = [...options]
  for (const value of legacyValues ?? []) {
    const trimmed = value.trim()
    if (trimmed && !merged.includes(trimmed)) merged.push(trimmed)
  }
  return merged
}

/** Same fallback for categories (including legacy subcategories). */
function withLegacyCategory(
  options: CategoryOption[],
  legacyName: string | undefined
): CategorySelectOption[] {
  const merged: CategorySelectOption[] = options.map((option) => ({
    ...option,
    isLegacy: false,
  }))
  const name = legacyName?.trim()
  if (name && !merged.some((option) => option.name === name)) {
    merged.push({ id: -1, name, slug: name, parentId: null, isLegacy: true })
  }
  return merged
}

type ProductFormProps = {
  initialValues?: Partial<ProductFormValues>
  mode: "create" | "edit"
  onSubmit: (values: ProductFormValues) => Promise<void> | void
  submitLabel: string
  onCancel: () => void
  isSubmitting?: boolean
  variant?: "shop" | "super"
  shops?: ShopOption[]
  /** When true, shop selector is read-only (edit mode). */
  shopSelectorLocked?: boolean
}

export function ProductForm({
  initialValues,
  mode,
  onSubmit,
  submitLabel,
  onCancel,
  isSubmitting = false,
  variant = "shop",
  shops = [],
  shopSelectorLocked = false,
}: ProductFormProps) {
  const {
    register,
    control,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<ProductFormInput, unknown, ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: {
      productType: "single",
      inStock: true,
      isPublic: true,
      isFeatured: false,
      isFreeShipping: false,
      enableStockAlert: false,
      images: [],
      specifications: [{ key: "", value: "" }],
      sizeOptions: [],
      colorOptions: [],
      variants: [],
      sellingPrice: 0,
      ...initialValues,
    },
  })

  // Dynamic arrays
  const {
    fields: specFields,
    append: appendSpec,
    remove: removeSpec,
  } = useFieldArray({ control, name: "specifications" })
  const {
    fields: variantFields,
    replace: replaceVariants,
    remove: removeVariant,
  } = useFieldArray({ control, name: "variants" })

  // Watch fields
  const imageValues = useWatch({ control, name: "images" }) || []
  const galleryInputRef = useRef<HTMLInputElement>(null)
  const galleryInputId = useId()
  const [imageUploading, setImageUploading] = useState(false)
  const [imageUploadError, setImageUploadError] = useState<string | null>(null)
  const [draggedGalleryIndex, setDraggedGalleryIndex] = useState<number | null>(
    null
  )
  const [dragOverGalleryIndex, setDragOverGalleryIndex] = useState<
    number | null
  >(null)
  const [galleryDragActive, setGalleryDragActive] = useState(false)
  const productType = useWatch({ control, name: "productType" })
  const enableStockAlert = useWatch({ control, name: "enableStockAlert" })
  const sellingPrice = useWatch({ control, name: "sellingPrice" }) || 0
  const buyingPrice = useWatch({ control, name: "buyingPrice" }) || 0
  const sizeOptions = useWatch({ control, name: "sizeOptions" }) || []
  const colorOptions = useWatch({ control, name: "colorOptions" }) || []
  const metaTitle = useWatch({ control, name: "metaTitle" })
  const shopIdValue = (useWatch({ control, name: "shopId" }) ?? null) as
    number | null
  // Super admin variant requires a shop before the form is usable.
  const shopLocked = variant === "super" && !shopIdValue
  const metaDescription = useWatch({ control, name: "metaDescription" })
  const categoryValue = useWatch({ control, name: "category" }) || ""
  const subcategoryValue = useWatch({ control, name: "subcategory" }) || ""

  const primaryImage = imageValues[0] ?? null
  const galleryImages = imageValues.slice(1)
  const numberOrUndefined = (value: unknown) =>
    value === "" || value === null || value === undefined
      ? undefined
      : Number(value)
  const numberOrZero = (value: unknown) =>
    value === "" || value === null || value === undefined ? 0 : Number(value)

  // Catalog options. Shop admins use the shop-scoped endpoints; super admins
  // load options for the shop currently selected in the form.
  const shopBrandsQuery = useQuery({
    queryKey: brandQueryKeys.list({ status: "active" }),
    queryFn: ({ signal }) => brandsApi.list({ status: "active" }, signal),
    enabled: variant === "shop",
    staleTime: 60 * 1000,
  })
  const shopCategoriesQuery = useQuery({
    queryKey: categoryQueryKeys.list({ status: "active" }),
    queryFn: ({ signal }) => categoriesApi.list({ status: "active" }, signal),
    enabled: variant === "shop",
    staleTime: 60 * 1000,
  })
  const shopSectionsQuery = useQuery({
    queryKey: sectionQueryKeys.list({ status: "active" }),
    queryFn: ({ signal }) => sectionsApi.list({ status: "active" }, signal),
    enabled: variant === "shop",
    staleTime: 60 * 1000,
  })
  const shopVariantOptionsQuery = useQuery({
    queryKey: variantQueryKeys.optionList({ status: "active" }),
    queryFn: ({ signal }) =>
      variantsApi.listOptions({ status: "active" }, signal),
    enabled: variant === "shop",
    staleTime: 60 * 1000,
  })

  const superCatalogShopId =
    variant === "super" && shopIdValue ? shopIdValue : null
  const superCatalogQuery = useQuery({
    queryKey: superCatalogQueryKeys.options(superCatalogShopId ?? 0),
    queryFn: ({ signal }): Promise<SuperCatalogOptions> => {
      if (superCatalogShopId === null) {
        return Promise.resolve({
          brands: [],
          categories: [],
          sections: [],
          sizeOptions: [],
          colorOptions: [],
        })
      }
      return superCatalogApi.getOptions(superCatalogShopId, signal)
    },
    enabled: superCatalogShopId !== null,
    staleTime: 60 * 1000,
  })

  const catalogReady =
    variant === "shop"
      ? shopBrandsQuery.isSuccess && shopCategoriesQuery.isSuccess
      : superCatalogShopId !== null && superCatalogQuery.isSuccess

  const sectionsReady =
    variant === "shop" ? shopSectionsQuery.isSuccess : catalogReady

  const rawBrandOptions: CatalogOption[] =
    variant === "shop"
      ? (shopBrandsQuery.data?.items ?? []).map(({ id, name, slug }) => ({
          id,
          name,
          slug,
        }))
      : (superCatalogQuery.data?.brands ?? [])

  const rawCategoryOptions: CategoryOption[] =
    variant === "shop"
      ? (shopCategoriesQuery.data?.items ?? []).map(
          ({ id, name, slug, parentId }) => ({ id, name, slug, parentId })
        )
      : (superCatalogQuery.data?.categories ?? [])

  const rawSectionOptions: CatalogOption[] =
    variant === "shop"
      ? (shopSectionsQuery.data?.items ?? []).map(({ id, name, slug }) => ({
          id,
          name,
          slug,
        }))
      : (superCatalogQuery.data?.sections ?? [])

  const rawSizeOptions: VariantOptionOption[] =
    variant === "shop"
      ? (shopVariantOptionsQuery.data?.items ?? [])
          .filter((option) => option.attribute === "size")
          .map(({ id, name, slug, attribute }) => ({
            id,
            name,
            slug,
            attribute,
          }))
      : (superCatalogQuery.data?.sizeOptions ?? [])

  const rawColorOptions: VariantOptionOption[] =
    variant === "shop"
      ? (shopVariantOptionsQuery.data?.items ?? [])
          .filter((option) => option.attribute === "color")
          .map(({ id, name, slug, attribute }) => ({
            id,
            name,
            slug,
            attribute,
          }))
      : (superCatalogQuery.data?.colorOptions ?? [])

  const initialBrandName = initialValues?.brand?.trim()
  const initialCategoryName = initialValues?.category?.trim()
  const initialSubcategoryName = initialValues?.subcategory?.trim()
  const initialSectionName = initialValues?.section?.trim()

  const brandOptions = withLegacyBrand(rawBrandOptions, initialBrandName)
  const sectionOptions = withLegacyOption(rawSectionOptions, initialSectionName)
  const availableSizeOptions = withLegacyValues(
    rawSizeOptions.map((option) => option.name),
    initialValues?.sizeOptions
  )
  const availableColorOptions = withLegacyValues(
    rawColorOptions.map((option) => option.name),
    initialValues?.colorOptions
  )
  const categoryOptions = withLegacyCategory(
    rawCategoryOptions.filter((option) => option.parentId === null),
    initialCategoryName
  )
  const selectedParent = categoryOptions.find(
    (option) => option.name === categoryValue
  )
  const subcategoryOptions = withLegacyCategory(
    selectedParent
      ? rawCategoryOptions.filter(
          (option) => option.parentId === selectedParent.id
        )
      : [],
    !categoryValue || categoryValue === initialCategoryName
      ? initialSubcategoryName
      : undefined
  )

  // Refs keep the first options load and the initial edit values from being
  // mistaken for a user-initiated category change.
  const previousShopIdRef = useRef<number | null>(shopIdValue)
  const previousCategoryRef = useRef(categoryValue)
  const catalogLoadedRef = useRef(false)

  // A super-admin product's catalog values belong to one shop. Clear them
  // when a different shop is picked so nothing leaks across tenants.
  useEffect(() => {
    if (variant !== "super") return
    if (previousShopIdRef.current === shopIdValue) return
    previousShopIdRef.current = shopIdValue
    catalogLoadedRef.current = false
    previousCategoryRef.current = ""
    setValue("brand", "", { shouldDirty: true, shouldValidate: true })
    setValue("category", "", { shouldDirty: true, shouldValidate: true })
    setValue("subcategory", "", { shouldDirty: true, shouldValidate: true })
    setValue("section", "", { shouldDirty: true, shouldValidate: true })
    setValue("sizeOptions", [], { shouldDirty: true, shouldValidate: true })
    setValue("colorOptions", [], { shouldDirty: true, shouldValidate: true })
    setValue("variants", [], { shouldDirty: true, shouldValidate: true })
  }, [shopIdValue, setValue, variant])

  // Drop a stale subcategory only after the real category changes and the
  // options for that category are available.
  useEffect(() => {
    if (!catalogReady) return
    if (!catalogLoadedRef.current) {
      catalogLoadedRef.current = true
      previousCategoryRef.current = categoryValue
      return
    }
    if (previousCategoryRef.current === categoryValue) return
    previousCategoryRef.current = categoryValue
    const allowed = new Set(subcategoryOptions.map((option) => option.name))
    if (subcategoryValue && !allowed.has(subcategoryValue)) {
      setValue("subcategory", "", { shouldDirty: true, shouldValidate: true })
    }
  }, [
    catalogReady,
    categoryValue,
    subcategoryOptions,
    subcategoryValue,
    setValue,
  ])

  // Calculations
  const profit = sellingPrice - buyingPrice
  const profitPercent =
    buyingPrice > 0 ? ((profit / buyingPrice) * 100).toFixed(1) : "0"

  // Variant generator — supports size-only, color-only and size + color
  // combinations while preserving price/SKU/stock already entered per row.
  const handleGenerateVariants = () => {
    if (sizeOptions.length === 0 && colorOptions.length === 0) return

    const sizes = sizeOptions.length > 0 ? sizeOptions : [""]
    const colors = colorOptions.length > 0 ? colorOptions : [""]

    // `variantFields` is a mount-time snapshot, so read the live form values
    // instead — otherwise edits typed into the table are lost on regenerate.
    const liveVariants = getValues("variants") ?? []
    const existing = new Map<
      string,
      { id: string; price: number; sku: string; stock: number }
    >()
    for (const variant of liveVariants) {
      existing.set(`${variant.size ?? ""}|${variant.color ?? ""}`, {
        id: variant.id,
        price: variant.price,
        sku: variant.sku,
        stock: variant.stock,
      })
    }

    const generated: NonNullable<ProductFormValues["variants"]> = []
    for (const size of sizes) {
      for (const color of colors) {
        if (!size && !color) continue
        const key = `${size}|${color}`
        const previous = existing.get(key)
        const sku = [size, color ? color.substring(0, 3).toUpperCase() : ""]
          .filter(Boolean)
          .join("-")
        generated.push({
          id: previous?.id ?? key,
          size,
          color,
          price: previous?.price ?? (sellingPrice || 0),
          sku: previous?.sku ?? sku,
          stock: previous?.stock ?? 0,
        })
      }
    }
    replaceVariants(generated)
  }

  function setImages(next: string[]) {
    setValue("images", next.slice(0, MAX_PRODUCT_IMAGES), {
      shouldDirty: true,
      shouldValidate: true,
    })
  }

  function handlePrimaryImageChange(url: string | null) {
    setImageUploadError(null)
    if (url) {
      // Replace primary but keep gallery.
      const next = [url, ...galleryImages]
      setImages(next)
      return
    }
    // Remove primary: promote first gallery image (if any) to primary.
    setImages(galleryImages)
  }

  async function handleGalleryUpload(files: FileList | null) {
    const selected = Array.from(files ?? [])
    if (galleryInputRef.current) galleryInputRef.current.value = ""
    if (selected.length === 0) return

    const remaining = MAX_GALLERY_IMAGES - galleryImages.length
    if (remaining <= 0) {
      setImageUploadError(`Maximum ${MAX_GALLERY_IMAGES} gallery images.`)
      return
    }

    const accepted = selected.slice(0, remaining)
    setImageUploadError(
      selected.length > remaining
        ? `Only ${remaining} more gallery image${remaining === 1 ? "" : "s"} can be added.`
        : null
    )
    setImageUploading(true)
    const uploaded: string[] = []

    for (const file of accepted) {
      const validationMessage = validateImageFile(file)
      if (validationMessage) {
        setImageUploadError(validationMessage)
        continue
      }
      try {
        const result = await uploadImage(file, "products")
        uploaded.push(result.url)
      } catch (error: unknown) {
        setImageUploadError(
          error instanceof Error
            ? error.message
            : "Upload failed. Please try again."
        )
      }
    }

    if (uploaded.length > 0) {
      setImages([...(primaryImage ? [primaryImage] : []), ...galleryImages, ...uploaded])
    }
    setImageUploading(false)
  }

  function removeGalleryImage(index: number) {
    const nextGallery = galleryImages.filter((_, i) => i !== index)
    setImages(primaryImage ? [primaryImage, ...nextGallery] : nextGallery)
  }

  function moveGalleryImage(index: number, direction: -1 | 1) {
    const target = index + direction
    if (target < 0 || target >= galleryImages.length) return
    const nextGallery = [...galleryImages]
    const [moved] = nextGallery.splice(index, 1)
    nextGallery.splice(target, 0, moved)
    setImages(primaryImage ? [primaryImage, ...nextGallery] : nextGallery)
  }

  function makePrimaryFromGallery(index: number) {
    const selected = galleryImages[index]
    if (!selected) return
    const nextGallery = galleryImages.filter((_, i) => i !== index)
    const next = [selected, ...(primaryImage ? [primaryImage] : []), ...nextGallery]
    setImages(next)
  }

  function handleGalleryDropZoneDrop(event: DragEvent<HTMLElement>) {
    if (!isFileDrag(event)) return
    event.preventDefault()
    setGalleryDragActive(false)
    if (imageUploading) return
    void handleGalleryUpload(event.dataTransfer.files)
  }

  const galleryDropZoneHandlers = {
    onDragEnter: (event: DragEvent<HTMLElement>) => {
      if (
        imageUploading ||
        galleryImages.length >= MAX_GALLERY_IMAGES ||
        !isFileDrag(event)
      ) {
        return
      }
      event.preventDefault()
      setGalleryDragActive(true)
    },
    onDragOver: (event: DragEvent<HTMLElement>) => {
      if (imageUploading || !isFileDrag(event)) return
      event.preventDefault()
      event.dataTransfer.dropEffect = "copy"
    },
    onDragLeave: (event: DragEvent<HTMLElement>) => {
      if (isOutsideTarget(event)) setGalleryDragActive(false)
    },
    onDrop: handleGalleryDropZoneDrop,
  }

  function handleGalleryCardDrop(targetIndex: number) {
    const sourceIndex = draggedGalleryIndex
    setDraggedGalleryIndex(null)
    setDragOverGalleryIndex(null)
    if (
      sourceIndex === null ||
      sourceIndex === targetIndex ||
      sourceIndex < 0 ||
      sourceIndex >= galleryImages.length ||
      targetIndex < 0 ||
      targetIndex >= galleryImages.length
    ) {
      return
    }
    const nextGallery = [...galleryImages]
    const [moved] = nextGallery.splice(sourceIndex, 1)
    nextGallery.splice(targetIndex, 0, moved)
    setImages(primaryImage ? [primaryImage, ...nextGallery] : nextGallery)
  }

  function makeGalleryCardDragHandlers(index: number) {
    return {
      draggable: !imageUploading,
      onDragStart: (event: DragEvent<HTMLElement>) => {
        if (imageUploading || isFileDrag(event)) {
          event.preventDefault()
          return
        }
        setDraggedGalleryIndex(index)
        event.dataTransfer.effectAllowed = "move"
        event.dataTransfer.setData("text/plain", String(index))
      },
      onDragEnd: () => {
        setDraggedGalleryIndex(null)
        setDragOverGalleryIndex(null)
      },
      onDragEnter: (event: DragEvent<HTMLElement>) => {
        if (draggedGalleryIndex === null || isFileDrag(event)) return
        event.preventDefault()
        if (draggedGalleryIndex !== index) setDragOverGalleryIndex(index)
      },
      onDragOver: (event: DragEvent<HTMLElement>) => {
        if (draggedGalleryIndex === null || isFileDrag(event)) return
        event.preventDefault()
        event.dataTransfer.dropEffect = "move"
        if (draggedGalleryIndex !== index) setDragOverGalleryIndex(index)
      },
      onDragLeave: (event: DragEvent<HTMLElement>) => {
        if (isOutsideTarget(event)) {
          setDragOverGalleryIndex((current) =>
            current === index ? null : current
          )
        }
      },
      onDrop: (event: DragEvent<HTMLElement>) => {
        if (isFileDrag(event)) return
        event.preventDefault()
        handleGalleryCardDrop(index)
      },
    }
  }

  // Guard: super admin variant cannot submit without a shop selected.
  // Button is disabled, but Enter key on inputs could still submit.
  const guardedSubmit = (values: ProductFormValues) => {
    if (variant === "super" && !values.shopId) {
      // Silent return — the disabled button + opacity-40 already signals
      // to the user that a shop must be picked first.
      return
    }
    return onSubmit(values)
  }

  const saveDraft = handleSubmit((values) => {
    if (variant === "super" && !values.shopId) return
    return onSubmit({ ...values, isPublic: false })
  })

  const backTo = variant === "super" ? "/admin/products" : "/shop/products"

  return (
    <div className="flex min-h-screen flex-col bg-(--bg-app)">
      {/* Top Header */}
      <div className="sticky top-0 z-10 border-b border-(--border-light) bg-(--bg-surface) px-6 py-3">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Link
              to={backTo}
              className="inline-flex items-center gap-2 text-sm! font-medium text-(--text-muted) transition-colors hover:text-(--primary)"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to products
            </Link>
            <h1 className="text-xl font-bold text-(--text-primary)">
              {mode === "create" ? "Add Product" : "Edit Product"}
            </h1>
            <p className="text-sm text-(--text-muted)">
              Create and configure a new product SKU, pricing, inventory,
              variants, and SEO.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="h-9 rounded-md px-4 text-sm font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
            >
              Discard
            </button>
            <button
              type="button"
              onClick={() => void saveDraft()}
              disabled={isSubmitting || shopLocked}
              className="h-9 rounded-md border border-(--border-light) bg-(--bg-surface) px-4 text-sm font-medium text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:opacity-50"
            >
              {isSubmitting ? "Saving..." : "Save as Hidden Draft"}
            </button>
            <button
              onClick={handleSubmit(guardedSubmit)}
              disabled={isSubmitting || shopLocked}
              className="flex h-9 items-center gap-1.5 rounded-md bg-(--primary) px-4 text-sm font-medium text-white hover:bg-(--primary-hover) disabled:opacity-50"
            >
              <CheckCircle2 className="size-4" />{" "}
              {isSubmitting ? "Saving..." : submitLabel}
            </button>
          </div>
        </div>
      </div>

      {/* Main Form Layout */}
      <form
        onSubmit={handleSubmit(guardedSubmit)}
        className="mx-auto w-full max-w-[1600px] flex-1 space-y-6 p-6"
      >
        {/* Shop selector — only for super admin variant */}
        {variant === "super" && (
          <ShopSelectorCard
            shops={shops}
            value={shopIdValue}
            onChange={(id) =>
              setValue("shopId", id, {
                shouldDirty: true,
                shouldValidate: true,
              })
            }
            locked={shopSelectorLocked}
          />
        )}

        {/* Content grid — locked when shop not selected (super variant) */}
        <div
          className={`grid grid-cols-1 gap-6 lg:grid-cols-3 ${
            shopLocked ? "pointer-events-none opacity-40 select-none" : ""
          }`}
        >
          {/* LEFT COLUMN (Spans 2 cols) */}
          <div className="space-y-6 lg:col-span-2">
            {/* Basic Information */}
            <SettingsCard
              title="Basic Information"
              description="Core catalog details"
            >
              <div className="space-y-2 md:col-span-2">
                {/* Product Name */}
                <FormField
                  label="Product Name"
                  required
                  icon={<Tag className="size-4" />}
                  placeholder="Enter product name"
                  error={errors.name?.message}
                  {...register("name")}
                />
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {/* Badge */}
                  <FormField
                    label="Badge"
                    placeholder="e.g. New, Sale"
                    {...register("badge")}
                  />
                  {/* Brand */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label className="block text-xs font-semibold text-(--text-primary)">
                        Brand
                      </label>
                      {variant === "shop" ? (
                        <Link
                          to="/shop/brands"
                          className="text-xs font-medium text-(--primary) hover:underline"
                        >
                          Manage brands
                        </Link>
                      ) : null}
                    </div>
                    <select
                      className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm outline-none focus:border-(--primary)"
                      {...register("brand")}
                    >
                      <option value="">
                        {catalogReady ? "Select brand" : "Loading brands..."}
                      </option>
                      {brandOptions.map((option) => (
                        <option key={option.id} value={option.name}>
                          {option.isLegacy
                            ? `${option.name} (legacy)`
                            : option.name}
                        </option>
                      ))}
                    </select>
                    {errors.brand && (
                      <FieldError>{errors.brand.message}</FieldError>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {/* Category */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label className="block text-xs font-semibold text-(--text-primary)">
                        Category <span className="text-red-500">*</span>
                      </label>
                      <div className="flex items-center gap-2">
                        {variant === "shop" ? (
                          <Link
                            to="/shop/categories"
                            className="text-xs font-medium text-(--primary) hover:underline"
                          >
                            View categories
                          </Link>
                        ) : null}
                      </div>
                    </div>
                    <select
                      className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm outline-none focus:border-(--primary)"
                      {...register("category")}
                    >
                      <option value="">
                        {catalogReady
                          ? "Select category"
                          : "Loading categories..."}
                      </option>
                      {categoryOptions.map((option) => (
                        <option key={option.id} value={option.name}>
                          {option.isLegacy
                            ? `${option.name} (legacy)`
                            : option.name}
                        </option>
                      ))}
                    </select>
                    {errors.category && (
                      <FieldError>{errors.category.message}</FieldError>
                    )}
                  </div>
                  {/* Subcategory */}
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-(--text-primary)">
                      Subcategory
                    </label>
                    <select
                      className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm outline-none focus:border-(--primary)"
                      {...register("subcategory")}
                    >
                      <option value="">
                        {catalogReady
                          ? "Select subcategory"
                          : "Loading subcategories..."}
                      </option>
                      {subcategoryOptions.map((option) => (
                        <option key={option.id} value={option.name}>
                          {option.isLegacy
                            ? `${option.name} (legacy)`
                            : option.name}
                        </option>
                      ))}
                    </select>
                    {errors.subcategory && (
                      <FieldError>{errors.subcategory.message}</FieldError>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label className="block text-xs font-semibold text-(--text-primary)">
                        Section
                      </label>
                      {variant === "shop" ? (
                        <Link
                          to="/shop/sections"
                          className="text-xs font-medium text-(--primary) hover:underline"
                        >
                          Manage sections
                        </Link>
                      ) : null}
                    </div>
                    <select
                      className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm outline-none focus:border-(--primary)"
                      {...register("section")}
                    >
                      <option value="">
                        {sectionsReady
                          ? "Select section"
                          : "Loading sections..."}
                      </option>
                      {sectionOptions.map((option) => (
                        <option key={option.id} value={option.name}>
                          {option.isLegacy
                            ? `${option.name} (legacy)`
                            : option.name}
                        </option>
                      ))}
                    </select>
                    {errors.section && (
                      <FieldError>{errors.section.message}</FieldError>
                    )}
                  </div>
                  {/* <FormField
                    label="Section"
                    placeholder="Featured Section"
                    {...register("section")}
                  />{" "} */}
                  <FormField
                    label="SKU"
                    icon={<Hash className="size-4" />}
                    placeholder="e.g. PROD-001"
                    error={errors.sku?.message}
                    {...register("sku")}
                  />
                </div>
                <div className="md:col-span-2">
                  <FormTextarea
                    label="Short Description"
                    rows={2}
                    placeholder="Brief summary..."
                    error={errors.shortDescription?.message}
                    {...register("shortDescription")}
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1.5 block text-xs font-semibold text-(--text-primary)">
                    Description
                  </label>
                  <textarea
                    rows={6}
                    className="block w-full resize-y rounded-md border border-(--border-light) bg-(--bg-app) p-3 text-sm text-(--text-primary) outline-none focus:border-(--primary)"
                    placeholder="পণ্যের বিবরণ লিখুন..."
                    {...register("description")}
                  />
                  {errors.description && (
                    <FieldError>{errors.description.message}</FieldError>
                  )}
                </div>
              </div>
            </SettingsCard>

            {/* Variants */}
            <SettingsCard
              title="Variants"
              description="Manage product options"
              badge={
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-(--text-muted)">Type:</span>
                  <label className="flex cursor-pointer items-center gap-1">
                    <input
                      type="radio"
                      value="single"
                      {...register("productType")}
                    />{" "}
                    Single
                  </label>
                  <label className="flex cursor-pointer items-center gap-1">
                    <input
                      type="radio"
                      value="variant"
                      {...register("productType")}
                    />{" "}
                    Variant
                  </label>
                </div>
              }
            >
              {productType === "variant" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-(--text-muted)">
                      Pick the sizes and colors this product is available in.
                    </p>
                    {variant === "shop" ? (
                      <Link
                        to="/shop/variants"
                        className="text-xs font-medium text-(--primary) hover:underline"
                      >
                        Manage options
                      </Link>
                    ) : null}
                  </div>
                  <div>
                    <label className="mb-2 block text-xs font-semibold text-(--text-primary)">
                      Size
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {availableSizeOptions.map((size) => (
                        <button
                          type="button"
                          key={size}
                          onClick={() =>
                            setValue(
                              "sizeOptions",
                              sizeOptions.includes(size)
                                ? sizeOptions.filter((s) => s !== size)
                                : [...sizeOptions, size]
                            )
                          }
                          className={`flex min-w-8 items-center justify-center rounded-full border px-2 py-1 text-xs transition-colors ${sizeOptions.includes(size) ? "border-(--primary) bg-(--primary) text-white" : "border-(--border-light) text-(--text-primary) hover:border-(--primary)"}`}
                        >
                          {size}
                        </button>
                      ))}
                      {availableSizeOptions.length === 0 ? (
                        <span className="text-xs text-(--text-muted)">
                          No active size options.
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div>
                    <label className="mb-2 block text-xs font-semibold text-(--text-primary)">
                      Color
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {availableColorOptions.map((color) => (
                        <button
                          type="button"
                          key={color}
                          onClick={() =>
                            setValue(
                              "colorOptions",
                              colorOptions.includes(color)
                                ? colorOptions.filter((c) => c !== color)
                                : [...colorOptions, color]
                            )
                          }
                          className={`flex items-center gap-1 rounded-full border px-3 py-1 text-xs transition-colors ${colorOptions.includes(color) ? "border-(--primary) bg-(--primary) text-white" : "border-(--border-light) text-(--text-primary) hover:border-(--primary)"}`}
                        >
                          {color}{" "}
                          {colorOptions.includes(color) && (
                            <X className="size-3" />
                          )}
                        </button>
                      ))}
                      {availableColorOptions.length === 0 ? (
                        <span className="text-xs text-(--text-muted)">
                          No active color options.
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateVariants}
                    disabled={
                      sizeOptions.length === 0 && colorOptions.length === 0
                    }
                    className="flex h-8 items-center gap-1.5 rounded-md bg-(--primary) px-4 text-xs font-medium text-white hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Layers className="size-3.5" /> Generate Variants
                  </button>
                  {errors.variants?.root?.message ? (
                    <FieldError>{errors.variants.root.message}</FieldError>
                  ) : typeof errors.variants?.message === "string" ? (
                    <FieldError>{errors.variants.message}</FieldError>
                  ) : null}
                  {variantFields.length > 0 && (
                    <div className="mt-4 overflow-hidden rounded border border-(--border-light)">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-(--bg-app) text-(--text-muted)">
                          <tr>
                            <th className="p-2">Variant</th>
                            <th className="p-2">Price</th>
                            <th className="p-2">SKU</th>
                            <th className="p-2">Stock</th>
                            <th className="p-2">
                              <span className="sr-only">Remove</span>
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-(--border-light)">
                          {variantFields.map((v, i) => (
                            <tr key={v.id}>
                              <td className="p-2">
                                {[v.size, v.color].filter(Boolean).join(" / ")}
                              </td>
                              <td className="p-2">
                                <input
                                  type="number"
                                  className="w-16 rounded border border-(--border-light) p-1"
                                  {...register(`variants.${i}.price`, {
                                    setValueAs: numberOrZero,
                                  })}
                                />
                              </td>
                              <td className="p-2">
                                <input
                                  type="text"
                                  className="w-20 rounded border border-(--border-light) p-1"
                                  {...register(`variants.${i}.sku`)}
                                />
                              </td>
                              <td className="p-2">
                                <input
                                  type="number"
                                  className="w-12 rounded border border-(--border-light) p-1"
                                  {...register(`variants.${i}.stock`, {
                                    setValueAs: numberOrZero,
                                  })}
                                />
                              </td>
                              <td className="p-2">
                                <button
                                  type="button"
                                  onClick={() => removeVariant(i)}
                                  aria-label={`Remove variant ${[v.size, v.color].filter(Boolean).join(" / ")}`}
                                  className="rounded p-1 text-red-500 hover:bg-red-50"
                                >
                                  <X className="size-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </SettingsCard>

            {/* SEO */}
            <SettingsCard
              title="Search Engine Optimization (SEO)"
              description="Google snippet optimization"
            >
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <FormField
                  label="Meta Title"
                  placeholder="SEO title"
                  {...register("metaTitle")}
                />
                <FormField
                  label="Meta Description"
                  placeholder="SEO description"
                  {...register("metaDescription")}
                />
                <div className="md:col-span-2">
                  <FormField
                    label="Keywords"
                    icon={<Hash className="size-4" />}
                    placeholder="Comma separated keywords"
                    {...register("keywords")}
                  />
                </div>
              </div>
              <div className="mt-4 rounded-md border border-(--border-light) bg-(--bg-app) p-3">
                <span className="text-xs font-semibold text-(--text-muted) uppercase">
                  Search Engine Preview
                </span>
                <p className="mt-1 cursor-pointer text-xs text-blue-600 hover:underline">
                  {metaTitle || "Product Title"}
                </p>
                <p className="text-xs text-green-700">
                  https://dzkom.com/products/...
                </p>
                <p className="mt-1 text-xs text-(--text-muted)">
                  {metaDescription || "No description provided."}
                </p>
              </div>
            </SettingsCard>
          </div>

          {/* RIGHT COLUMN (Spans 1 col) */}
          <div className="space-y-6">
            {/* Pricing & Stock */}
            <SettingsCard
              title="Pricing & Stock"
              badge={
                <span className="rounded bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-700">
                  Profit: ৳ {profit} ({profitPercent}%)
                </span>
              }
            >
              <div className="grid grid-cols-2 gap-3">
                <FormField
                  label="Selling Price"
                  required
                  type="number"
                  min={1}
                  error={errors.sellingPrice?.message}
                  {...register("sellingPrice", { setValueAs: numberOrZero })}
                />
                <FormField
                  label="Regular Price"
                  type="number"
                  min={1}
                  error={errors.regularPrice?.message}
                  {...register("regularPrice", { setValueAs: numberOrUndefined })}
                />
                <FormField
                  label="Buying Price"
                  type="number"
                  min={0}
                  error={errors.buyingPrice?.message}
                  {...register("buyingPrice", { setValueAs: numberOrUndefined })}
                />
                <FormField
                  label="Stock"
                  type="number"
                  min={0}
                  error={errors.stock?.message}
                  {...register("stock", { setValueAs: numberOrUndefined })}
                />
              </div>
            </SettingsCard>

            {/* Visibility & Shipping */}
            <SettingsCard title="Visibility & Shipping">
              <div className="mb-2 grid grid-cols-2 gap-3">
                <label className="flex cursor-pointer items-center gap-2 text-xs">
                  <input type="checkbox" {...register("inStock")} /> In Stock
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-xs">
                  <input type="checkbox" {...register("isPublic")} /> Public
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-xs">
                  <input type="checkbox" {...register("isFeatured")} /> Featured
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-xs">
                  <input type="checkbox" {...register("isFreeShipping")} /> Free
                  Shipping
                </label>
              </div>
              <p className="text-xs text-(--text-muted)">
                Note: Stock availability is automatically synced from Stock
                quantity on save.
              </p>
              <hr className="my-3 border-(--border-light)" />
              <label className="flex cursor-pointer items-center justify-between text-xs font-semibold">
                Enable Stock Alert & Constraints
                <Controller
                  control={control}
                  name="enableStockAlert"
                  render={({ field }) => (
                    <FormToggle
                      checked={field.value ?? false}
                      onChange={field.onChange}
                    />
                  )}
                />
              </label>
              {enableStockAlert && (
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <FormField
                    label="Alert Qty"
                    type="number"
                    min={0}
                    error={errors.stockAlertQty?.message}
                    {...register("stockAlertQty", {
                      setValueAs: numberOrUndefined,
                    })}
                  />
                  <FormField
                    label="Max Order"
                    type="number"
                    min={0}
                    error={errors.maxOrderQty?.message}
                    {...register("maxOrderQty", {
                      setValueAs: numberOrUndefined,
                    })}
                  />
                  <FormField
                    label="Rank"
                    type="number"
                    min={0}
                    error={errors.rank?.message}
                    {...register("rank", { setValueAs: numberOrUndefined })}
                  />
                </div>
              )}
            </SettingsCard>

            {/* Product Images — primary + gallery stored as [primary, ...gallery] */}
            <SettingsCard
              title="Product Images"
              description={`${imageValues.length} / ${MAX_PRODUCT_IMAGES} uploaded (1 primary + up to ${MAX_GALLERY_IMAGES} gallery)`}
            >
              {/* Primary / Main Image */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-(--text-primary)">
                    Primary / Main Image{" "}
                    <span className="font-normal text-(--text-muted)">
                      (Required — 1 image)
                    </span>
                  </h3>
                </div>
                <ImageUploadField
                  folder="products"
                  aspect="square"
                  value={primaryImage}
                  onChange={handlePrimaryImageChange}
                  hint="Shown as the main product image on catalog, storefront, landing pages & orders."
                  error={errors.images?.message}
                />
              </div>

              <hr className="border-(--border-light)" />

              {/* Gallery Images */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-(--text-primary)">
                    Gallery Images{" "}
                    <span className="font-normal text-(--text-muted)">
                      (Optional — up to {MAX_GALLERY_IMAGES} extra images)
                    </span>
                  </h3>
                  <span className="text-xs text-(--text-muted)">
                    {galleryImages.length} / {MAX_GALLERY_IMAGES}
                  </span>
                </div>

                <input
                  ref={galleryInputRef}
                  id={galleryInputId}
                  type="file"
                  accept={IMAGE_ACCEPT_ATTRIBUTE}
                  multiple
                  className="sr-only"
                  disabled={
                    imageUploading || galleryImages.length >= MAX_GALLERY_IMAGES
                  }
                  onChange={(event) =>
                    void handleGalleryUpload(event.target.files)
                  }
                  aria-label="Upload gallery images"
                />

                {galleryImages.length > 0 && (
                  <div className="grid grid-cols-2 gap-3">
                    {galleryImages.map((url, index) => (
                      <div
                        key={`${url}-${index}`}
                        {...makeGalleryCardDragHandlers(index)}
                        className={`overflow-hidden rounded-lg border bg-(--bg-surface) transition-colors ${
                          dragOverGalleryIndex === index
                            ? "border-(--primary) ring-2 ring-(--primary)/25"
                            : draggedGalleryIndex === index
                              ? "border-(--primary) opacity-60"
                              : "border-(--border-light)"
                        } ${imageUploading ? "" : "cursor-grab active:cursor-grabbing"}`}
                      >
                        <div className="relative aspect-4/3 bg-(--bg-app)">
                          <img
                            src={url}
                            alt={`Gallery image ${index + 1}`}
                            draggable={false}
                            className="size-full object-cover"
                          />
                          <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-0.5 rounded bg-(--bg-surface)/90 px-1.5 py-0.5 text-xs font-medium text-(--text-primary)">
                            <GripVertical className="size-3" />
                            #{index + 2}
                          </span>
                          <button
                            type="button"
                            aria-label={`Remove gallery image ${index + 1}`}
                            onClick={() => removeGalleryImage(index)}
                            className="absolute top-1.5 right-1.5 inline-flex size-6 items-center justify-center rounded bg-(--bg-surface)/90 text-(--text-primary) transition-colors hover:text-(--status-cancelled-text)"
                          >
                            <X className="size-3.5" />
                          </button>
                        </div>
                        <div className="flex items-center justify-between gap-1 border-t border-(--border-light) px-2 py-1.5">
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              aria-label={`Move gallery image ${index + 1} left`}
                              disabled={index === 0}
                              onClick={() => moveGalleryImage(index, -1)}
                              className="inline-flex size-7 shrink-0 items-center justify-center rounded text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) disabled:opacity-30"
                            >
                              <ChevronLeft className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Move gallery image ${index + 1} right`}
                              disabled={index === galleryImages.length - 1}
                              onClick={() => moveGalleryImage(index, 1)}
                              className="inline-flex size-7 shrink-0 items-center justify-center rounded text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) disabled:opacity-30"
                            >
                              <ChevronRight className="size-3.5" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => makePrimaryFromGallery(index)}
                            className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded px-2 text-xs font-medium text-(--primary) transition-colors hover:bg-(--primary-soft)"
                          >
                            <Star className="size-3 fill-current" />
                            Main
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <label
                  htmlFor={galleryInputId}
                  {...galleryDropZoneHandlers}
                  className={`group flex min-h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed bg-(--bg-app) px-4 py-5 text-center transition-colors ${
                    galleryDragActive
                      ? "border-(--primary) bg-(--primary-soft)/30"
                      : "border-(--border-light) hover:border-(--primary) hover:bg-(--primary-soft)/30"
                  } ${
                    imageUploading ||
                    galleryImages.length >= MAX_GALLERY_IMAGES
                      ? "cursor-not-allowed opacity-50"
                      : ""
                  }`}
                >
                  <span className="flex size-10 items-center justify-center rounded-full bg-(--primary-soft) text-(--primary) transition-transform group-hover:scale-105">
                    {imageUploading ? (
                      <Loader2 className="size-5 animate-spin" />
                    ) : (
                      <ImagePlus className="size-5" />
                    )}
                  </span>
                  <span className="text-sm font-medium text-(--text-primary)">
                    {imageUploading
                      ? "Uploading..."
                      : galleryImages.length >= MAX_GALLERY_IMAGES
                        ? `Maximum ${MAX_GALLERY_IMAGES} gallery images reached`
                        : "Click or drag & drop gallery images"}
                  </span>
                  <span className="text-xs text-(--text-muted)">
                    PNG, JPG, WebP · max 5 MB each · up to 9 extra
                  </span>
                </label>

                {imageUploadError && (
                  <InlineNotice
                    message={imageUploadError}
                    variant="error"
                    ariaLive="assertive"
                    dismissLabel="Dismiss image upload error"
                    onDismiss={() => setImageUploadError(null)}
                    className="mt-3 flex items-center justify-between gap-3 rounded-md border border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 px-3 py-2 text-xs text-(--status-cancelled-text)"
                  />
                )}
              </div>
            </SettingsCard>

            {/* Specifications */}
            <SettingsCard
              title="Specifications"
              badge={
                <button
                  type="button"
                  onClick={() => appendSpec({ key: "", value: "" })}
                  className="flex items-center gap-1 text-xs font-medium text-(--primary) hover:underline"
                >
                  <Plus className="size-3" /> Add Row
                </button>
              }
            >
              <div className="space-y-2">
                {specFields.map((field, index) => (
                  <div key={field.id} className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Key (e.g. Material)"
                      className="h-9 w-1/3 rounded-md border border-(--border-light) px-3 text-xs"
                      {...register(`specifications.${index}.key`)}
                    />
                    <input
                      type="text"
                      placeholder="Value (e.g. Cotton)"
                      className="h-9 flex-1 rounded-md border border-(--border-light) px-3 text-xs"
                      {...register(`specifications.${index}.value`)}
                    />
                    <button
                      type="button"
                      onClick={() => removeSpec(index)}
                      className="rounded p-1 text-red-500 hover:bg-red-50"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ))}
                {errors.specifications && (
                  <FieldError>
                    {typeof errors.specifications.message === "string"
                      ? errors.specifications.message
                      : "Check specification key and value for each row."}
                  </FieldError>
                )}
              </div>
            </SettingsCard>

            {/* Related Products (Coming Soon) */}
            <SettingsCard title="Related Products" description="Upsell links">
              <p className="text-xs text-(--text-muted)">
                Related products linking is coming soon.
              </p>
            </SettingsCard>
          </div>
          {/* end grid */}
        </div>
        {/* end lock wrapper */}
      </form>
    </div>
  )
}
