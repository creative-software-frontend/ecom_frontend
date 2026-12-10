export type CatalogStatusFilter = "all" | "active" | "inactive"
export type CategoryLevelFilter = "all" | "parent" | "subcategory"

export type CatalogCounts = {
  total: number
  active: number
  inactive: number
  linkedProducts: number
  empty: number
}

export type CategoryCounts = CatalogCounts & {
  parents: number
  subcategories: number
}

export type Brand = {
  id: number
  name: string
  slug: string
  logoUrl: string | null
  description: string | null
  productCount: number
  isActive: boolean
}

export type Category = {
  id: number
  parentId: number | null
  parentName: string | null
  childrenCount: number
  name: string
  slug: string
  description: string | null
  productCount: number
  isActive: boolean
  /** Raw relation/count objects from the API, kept for callers that need them. */
  parent?: { id: number; name: string } | null
  _count?: { children: number }
}

export type BrandWriteInput = {
  name: string
  logoUrl?: string | null
  description?: string | null
  isActive?: boolean
}

export type CategoryWriteInput = {
  name: string
  parentId?: number | null
  description?: string | null
  isActive?: boolean
}

export type BrandListParams = {
  q?: string
  status?: CatalogStatusFilter
}

export type CategoryListParams = BrandListParams & {
  level?: CategoryLevelFilter
}

export type BrandListResponse = {
  items: Brand[]
  counts: CatalogCounts
}

export type CategoryListResponse = {
  items: Category[]
  counts: CategoryCounts
}

export type CatalogOption = {
  id: number
  name: string
  slug: string
}

export type CategoryOption = CatalogOption & {
  parentId: number | null
}

export type VariantAttribute = "size" | "color"
export type VariantAttributeFilter = "all" | VariantAttribute

export type VariantOptionOption = CatalogOption & {
  attribute: VariantAttribute
}

/* ================================================================
   Product sections — server generates/locks the slug.
   ================================================================ */

/** Section row as returned by create/update (no computed product count). */
export type SectionRecord = {
  id: number
  name: string
  slug: string
  description: string | null
  isActive: boolean
}

/** Section row as returned by the list endpoint. */
export type Section = SectionRecord & {
  productCount: number
}

export type SectionWriteInput = {
  name: string
  description?: string | null
  isActive?: boolean
}

export type SectionListParams = {
  q?: string
  status?: CatalogStatusFilter
}

export type SectionListResponse = {
  items: Section[]
  counts: CatalogCounts
}

/* ================================================================
   Variant options (sizes & colors) and cross-product SKU rows.
   ================================================================ */

export type VariantOption = {
  id: number
  attribute: VariantAttribute
  name: string
  slug: string
  isActive: boolean
}

export type VariantOptionCounts = {
  total: number
  sizes: number
  colors: number
  active: number
  inactive: number
}

export type VariantOptionWriteInput = {
  attribute: VariantAttribute
  name: string
  isActive?: boolean
}

/** Attribute is locked after create, so it is never sent on update. */
export type VariantOptionUpdateInput = {
  name?: string
  isActive?: boolean
}

export type VariantOptionListParams = {
  q?: string
  status?: CatalogStatusFilter
  attribute?: VariantAttributeFilter
}

export type VariantOptionListResponse = {
  items: VariantOption[]
  counts: VariantOptionCounts
}

export type ProductVariantRow = {
  id: number
  productId: number
  productName: string
  productSlug: string
  productIsActive: boolean
  productIsBlocked: boolean
  parentPrice: number
  size: string | null
  color: string | null
  sku: string | null
  price: number
  stock: number
  updatedAt: string
}

export type ProductVariantCounts = {
  totalVariants: number
  variantProducts: number
  outOfStockVariants: number
  totalVariantStock: number
}

export type ProductVariantsListParams = {
  q?: string
  productId?: number
}

export type ProductVariantsListResponse = {
  items: ProductVariantRow[]
  counts: ProductVariantCounts
}

export type SuperCatalogOptions = {
  brands: CatalogOption[]
  categories: CategoryOption[]
  sections: CatalogOption[]
  sizeOptions: VariantOptionOption[]
  colorOptions: VariantOptionOption[]
}
