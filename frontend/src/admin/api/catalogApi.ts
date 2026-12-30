import { apiRequest } from "./client"
import { buildQueryString, withQuery } from "./queryParams"
import type {
  Brand,
  BrandListParams,
  BrandListResponse,
  BrandWriteInput,
  Category,
  CategoryListParams,
  CategoryListResponse,
  CategoryWriteInput,
  ProductVariantsListParams,
  ProductVariantsListResponse,
  SectionListParams,
  SectionListResponse,
  SectionRecord,
  SectionWriteInput,
  SuperCatalogOptions,
  VariantOption,
  VariantOptionListParams,
  VariantOptionListResponse,
  VariantOptionUpdateInput,
  VariantOptionWriteInput,
} from "../types/catalog"

export const brandsApi = {
  list(
    params: BrandListParams = {},
    signal?: AbortSignal
  ): Promise<BrandListResponse> {
    const qs = buildQueryString({ q: params.q?.trim(), status: params.status })
    return apiRequest<BrandListResponse>(withQuery("/shop/brands", qs), {
      signal,
    })
  },

  create(input: BrandWriteInput): Promise<Brand> {
    return apiRequest<Brand>("/shop/brands", { method: "POST", body: input })
  },

  update(id: number | string, input: BrandWriteInput): Promise<Brand> {
    return apiRequest<Brand>(`/shop/brands/${encodeURIComponent(String(id))}`, {
      method: "PUT",
      body: input,
    })
  },

  remove(id: number | string): Promise<void> {
    return apiRequest<void>(`/shop/brands/${encodeURIComponent(String(id))}`, {
      method: "DELETE",
    })
  },
}

export const brandQueryKeys = {
  all: ["admin", "brands"] as const,
  lists: () => [...brandQueryKeys.all, "list"] as const,
  list: (params: BrandListParams = {}) =>
    [...brandQueryKeys.lists(), params] as const,
  detail: (id: number | string) =>
    [...brandQueryKeys.all, "detail", id] as const,
}

export const categoriesApi = {
  list(
    params: CategoryListParams = {},
    signal?: AbortSignal
  ): Promise<CategoryListResponse> {
    const qs = buildQueryString({
      q: params.q?.trim(),
      status: params.status,
      level: params.level,
    })
    return apiRequest<CategoryListResponse>(withQuery("/shop/categories", qs), {
      signal,
    })
  },

  create(input: CategoryWriteInput): Promise<Category> {
    return apiRequest<Category>("/shop/categories", {
      method: "POST",
      body: input,
    })
  },

  update(id: number | string, input: CategoryWriteInput): Promise<Category> {
    return apiRequest<Category>(
      `/shop/categories/${encodeURIComponent(String(id))}`,
      { method: "PUT", body: input }
    )
  },

  remove(id: number | string): Promise<void> {
    return apiRequest<void>(
      `/shop/categories/${encodeURIComponent(String(id))}`,
      { method: "DELETE" }
    )
  },
}

export const categoryQueryKeys = {
  all: ["admin", "categories"] as const,
  lists: () => [...categoryQueryKeys.all, "list"] as const,
  list: (params: CategoryListParams = {}) =>
    [...categoryQueryKeys.lists(), params] as const,
  detail: (id: number | string) =>
    [...categoryQueryKeys.all, "detail", id] as const,
}

export const superCatalogApi = {
  getOptions(
    shopId: number,
    signal?: AbortSignal
  ): Promise<SuperCatalogOptions> {
    return apiRequest<SuperCatalogOptions>(
      `/admin/super/shops/${encodeURIComponent(String(shopId))}/catalog-options`,
      { signal }
    )
  },
}

export const superCatalogQueryKeys = {
  all: ["admin", "super", "catalog-options"] as const,
  options: (shopId: number) => [...superCatalogQueryKeys.all, shopId] as const,
}

export const superBrandsApi = {
  list(
    params: BrandListParams = {},
    signal?: AbortSignal
  ): Promise<BrandListResponse> {
    const qs = buildQueryString({ q: params.q?.trim(), status: params.status })
    return apiRequest<BrandListResponse>(withQuery("/admin/super/brands", qs), {
      signal,
    })
  },

  create(input: BrandWriteInput): Promise<Brand> {
    return apiRequest<Brand>("/admin/super/brands", {
      method: "POST",
      body: input,
    })
  },

  update(id: number | string, input: BrandWriteInput): Promise<Brand> {
    return apiRequest<Brand>(
      `/admin/super/brands/${encodeURIComponent(String(id))}`,
      { method: "PUT", body: input }
    )
  },

  remove(id: number | string): Promise<void> {
    return apiRequest<void>(
      `/admin/super/brands/${encodeURIComponent(String(id))}`,
      { method: "DELETE" }
    )
  },
}

export const superBrandQueryKeys = {
  all: ["admin", "super", "brands"] as const,
  lists: () => [...superBrandQueryKeys.all, "list"] as const,
  list: (params: BrandListParams = {}) =>
    [...superBrandQueryKeys.lists(), params] as const,
}

export const superCategoriesApi = {
  list(
    params: CategoryListParams = {},
    signal?: AbortSignal
  ): Promise<CategoryListResponse> {
    const qs = buildQueryString({
      q: params.q?.trim(),
      status: params.status,
      level: params.level,
    })
    return apiRequest<CategoryListResponse>(
      withQuery("/admin/super/categories", qs),
      { signal }
    )
  },

  create(input: CategoryWriteInput): Promise<Category> {
    return apiRequest<Category>("/admin/super/categories", {
      method: "POST",
      body: input,
    })
  },

  update(id: number | string, input: CategoryWriteInput): Promise<Category> {
    return apiRequest<Category>(
      `/admin/super/categories/${encodeURIComponent(String(id))}`,
      { method: "PUT", body: input }
    )
  },

  remove(id: number | string): Promise<void> {
    return apiRequest<void>(
      `/admin/super/categories/${encodeURIComponent(String(id))}`,
      { method: "DELETE" }
    )
  },
}

export const superCategoryQueryKeys = {
  all: ["admin", "super", "categories"] as const,
  lists: () => [...superCategoryQueryKeys.all, "list"] as const,
  list: (params: CategoryListParams = {}) =>
    [...superCategoryQueryKeys.lists(), params] as const,
}

export const superSectionsApi = {
  list(
    params: SectionListParams = {},
    signal?: AbortSignal
  ): Promise<SectionListResponse> {
    const qs = buildQueryString({ q: params.q?.trim(), status: params.status })
    return apiRequest<SectionListResponse>(
      withQuery("/admin/super/sections", qs),
      { signal }
    )
  },

  create(input: SectionWriteInput): Promise<SectionRecord> {
    return apiRequest<SectionRecord>("/admin/super/sections", {
      method: "POST",
      body: input,
    })
  },

  update(
    id: number | string,
    input: SectionWriteInput
  ): Promise<SectionRecord> {
    return apiRequest<SectionRecord>(
      `/admin/super/sections/${encodeURIComponent(String(id))}`,
      { method: "PUT", body: input }
    )
  },

  remove(id: number | string): Promise<void> {
    return apiRequest<void>(
      `/admin/super/sections/${encodeURIComponent(String(id))}`,
      { method: "DELETE" }
    )
  },
}

export const superSectionQueryKeys = {
  all: ["admin", "super", "sections"] as const,
  lists: () => [...superSectionQueryKeys.all, "list"] as const,
  list: (params: SectionListParams = {}) =>
    [...superSectionQueryKeys.lists(), params] as const,
}

export const sectionsApi = {
  list(
    params: SectionListParams = {},
    signal?: AbortSignal
  ): Promise<SectionListResponse> {
    const qs = buildQueryString({ q: params.q?.trim(), status: params.status })
    return apiRequest<SectionListResponse>(withQuery("/shop/sections", qs), {
      signal,
    })
  },

  create(input: SectionWriteInput): Promise<SectionRecord> {
    return apiRequest<SectionRecord>("/shop/sections", {
      method: "POST",
      body: input,
    })
  },

  update(
    id: number | string,
    input: SectionWriteInput
  ): Promise<SectionRecord> {
    return apiRequest<SectionRecord>(
      `/shop/sections/${encodeURIComponent(String(id))}`,
      { method: "PUT", body: input }
    )
  },

  remove(id: number | string): Promise<void> {
    return apiRequest<void>(
      `/shop/sections/${encodeURIComponent(String(id))}`,
      { method: "DELETE" }
    )
  },
}

export const sectionQueryKeys = {
  all: ["admin", "sections"] as const,
  lists: () => [...sectionQueryKeys.all, "list"] as const,
  list: (params: SectionListParams = {}) =>
    [...sectionQueryKeys.lists(), params] as const,
  detail: (id: number | string) =>
    [...sectionQueryKeys.all, "detail", id] as const,
}

export const variantsApi = {
  listOptions(
    params: VariantOptionListParams = {},
    signal?: AbortSignal
  ): Promise<VariantOptionListResponse> {
    const qs = buildQueryString({
      q: params.q?.trim(),
      status: params.status,
      attribute: params.attribute,
    })
    return apiRequest<VariantOptionListResponse>(
      withQuery("/shop/variants/options", qs),
      { signal }
    )
  },

  createOption(input: VariantOptionWriteInput): Promise<VariantOption> {
    return apiRequest<VariantOption>("/shop/variants/options", {
      method: "POST",
      body: input,
    })
  },

  updateOption(
    id: number | string,
    input: VariantOptionUpdateInput
  ): Promise<VariantOption> {
    return apiRequest<VariantOption>(
      `/shop/variants/options/${encodeURIComponent(String(id))}`,
      { method: "PUT", body: input }
    )
  },

  removeOption(id: number | string): Promise<void> {
    return apiRequest<void>(
      `/shop/variants/options/${encodeURIComponent(String(id))}`,
      { method: "DELETE" }
    )
  },

  listProducts(
    params: ProductVariantsListParams = {},
    signal?: AbortSignal
  ): Promise<ProductVariantsListResponse> {
    const qs = buildQueryString({
      q: params.q?.trim(),
      productId: params.productId,
    })
    return apiRequest<ProductVariantsListResponse>(
      withQuery("/shop/variants/products", qs),
      { signal }
    )
  },
}

export const variantQueryKeys = {
  all: ["admin", "variants"] as const,
  options: () => [...variantQueryKeys.all, "options"] as const,
  optionList: (params: VariantOptionListParams = {}) =>
    [...variantQueryKeys.options(), "list", params] as const,
  products: () => [...variantQueryKeys.all, "products"] as const,
  productList: (params: ProductVariantsListParams = {}) =>
    [...variantQueryKeys.products(), "list", params] as const,
}
