-- Add headless landing page fields: per-shop URL slug, ordered product IDs, and SEO metadata.
ALTER TABLE `landing_pages`
  ADD COLUMN `slug` VARCHAR(150) NULL,
  ADD COLUMN `product_ids_json` JSON NULL,
  ADD COLUMN `seo_json` JSON NULL;

CREATE UNIQUE INDEX `landing_pages_shop_id_slug_key` ON `landing_pages`(`shop_id`, `slug`);
