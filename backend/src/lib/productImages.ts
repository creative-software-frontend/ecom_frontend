function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is string =>
      typeof item === "string" && item.trim().length > 0,
  );
}

/**
 * Normalize a product record into the non-breaking image contract:
 *   - mainImage: primary image URL/path (or null if none)
 *   - galleryImages: additional gallery URLs/paths (excluding mainImage)
 *   - images: backward-compatible combined array [mainImage, ...galleryImages]
 *
 * Works seamlessly for both new rows (with mainImage/galleryImages columns)
 * and legacy rows/mocks that only populate `images`.
 */
export function normalizeProductImages<
  T extends {
    images: unknown;
    mainImage?: string | null;
    galleryImages?: unknown;
  },
>(
  product: T,
): T & {
  mainImage: string | null;
  galleryImages: string[];
  images: string[];
} {
  const legacyImages = asStringArray(product.images);
  const explicitMain =
    typeof product.mainImage === "string" && product.mainImage.trim().length > 0
      ? product.mainImage.trim()
      : null;

  const mainImage = explicitMain ?? legacyImages[0] ?? null;
  const galleryImages = Array.isArray(product.galleryImages)
    ? asStringArray(product.galleryImages)
    : legacyImages.slice(mainImage ? 1 : 0);
  const images = mainImage ? [mainImage, ...galleryImages] : galleryImages;

  return {
    ...product,
    mainImage,
    galleryImages,
    images,
  };
}
