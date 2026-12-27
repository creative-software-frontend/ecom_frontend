-- Add shop-owned product sections and variant options (additive, idempotent seeds).

CREATE TABLE IF NOT EXISTS `product_sections` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `shop_id` INT NOT NULL,
  `name` VARCHAR(191) NOT NULL,
  `slug` VARCHAR(191) NOT NULL,
  `description` TEXT NULL,
  `is_active` BOOLEAN NOT NULL DEFAULT true,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

  INDEX `product_sections_shop_id_is_active_idx`(`shop_id`, `is_active`),
  UNIQUE INDEX `product_sections_shop_id_slug_key`(`shop_id`, `slug`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `variant_options` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `shop_id` INT NOT NULL,
  `attribute` VARCHAR(20) NOT NULL,
  `name` VARCHAR(50) NOT NULL,
  `slug` VARCHAR(80) NOT NULL,
  `is_active` BOOLEAN NOT NULL DEFAULT true,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

  INDEX `variant_options_shop_id_attribute_is_active_idx`(`shop_id`, `attribute`, `is_active`),
  UNIQUE INDEX `variant_options_shop_id_attribute_slug_key`(`shop_id`, `attribute`, `slug`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Foreign keys (add only when missing). MariaDB/MySQL has no ADD CONSTRAINT IF NOT EXISTS,
-- but this migration runs once via prisma migrate deploy; keep names explicit for consistency.
ALTER TABLE `product_sections`
  ADD CONSTRAINT `product_sections_shop_id_fkey`
  FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `variant_options`
  ADD CONSTRAINT `variant_options_shop_id_fkey`
  FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Seed default sections for all existing shops (idempotent).
INSERT INTO `product_sections` (`shop_id`, `name`, `slug`, `description`, `is_active`, `created_at`, `updated_at`)
SELECT s.`id`, 'Flash Sale', 'flash-sale', NULL, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `shops` s
WHERE NOT EXISTS (
  SELECT 1 FROM `product_sections` ps WHERE ps.`shop_id` = s.`id` AND ps.`slug` = 'flash-sale'
);

INSERT INTO `product_sections` (`shop_id`, `name`, `slug`, `description`, `is_active`, `created_at`, `updated_at`)
SELECT s.`id`, 'New Arrivals', 'new-arrivals', NULL, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `shops` s
WHERE NOT EXISTS (
  SELECT 1 FROM `product_sections` ps WHERE ps.`shop_id` = s.`id` AND ps.`slug` = 'new-arrivals'
);

INSERT INTO `product_sections` (`shop_id`, `name`, `slug`, `description`, `is_active`, `created_at`, `updated_at`)
SELECT s.`id`, 'Featured Products', 'featured-products', NULL, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `shops` s
WHERE NOT EXISTS (
  SELECT 1 FROM `product_sections` ps WHERE ps.`shop_id` = s.`id` AND ps.`slug` = 'featured-products'
);

INSERT INTO `product_sections` (`shop_id`, `name`, `slug`, `description`, `is_active`, `created_at`, `updated_at`)
SELECT s.`id`, 'Upcoming Products', 'upcoming-products', NULL, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `shops` s
WHERE NOT EXISTS (
  SELECT 1 FROM `product_sections` ps WHERE ps.`shop_id` = s.`id` AND ps.`slug` = 'upcoming-products'
);

-- Seed starter size options for all existing shops (idempotent).
INSERT INTO `variant_options` (`shop_id`, `attribute`, `name`, `slug`, `is_active`, `created_at`, `updated_at`)
SELECT s.`id`, 'size', 'S', 's', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `shops` s
WHERE NOT EXISTS (
  SELECT 1 FROM `variant_options` vo WHERE vo.`shop_id` = s.`id` AND vo.`attribute` = 'size' AND vo.`slug` = 's'
);

INSERT INTO `variant_options` (`shop_id`, `attribute`, `name`, `slug`, `is_active`, `created_at`, `updated_at`)
SELECT s.`id`, 'size', 'M', 'm', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `shops` s
WHERE NOT EXISTS (
  SELECT 1 FROM `variant_options` vo WHERE vo.`shop_id` = s.`id` AND vo.`attribute` = 'size' AND vo.`slug` = 'm'
);

INSERT INTO `variant_options` (`shop_id`, `attribute`, `name`, `slug`, `is_active`, `created_at`, `updated_at`)
SELECT s.`id`, 'size', 'L', 'l', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `shops` s
WHERE NOT EXISTS (
  SELECT 1 FROM `variant_options` vo WHERE vo.`shop_id` = s.`id` AND vo.`attribute` = 'size' AND vo.`slug` = 'l'
);

INSERT INTO `variant_options` (`shop_id`, `attribute`, `name`, `slug`, `is_active`, `created_at`, `updated_at`)
SELECT s.`id`, 'size', 'XL', 'xl', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `shops` s
WHERE NOT EXISTS (
  SELECT 1 FROM `variant_options` vo WHERE vo.`shop_id` = s.`id` AND vo.`attribute` = 'size' AND vo.`slug` = 'xl'
);

-- Seed starter color options for all existing shops (idempotent).
INSERT INTO `variant_options` (`shop_id`, `attribute`, `name`, `slug`, `is_active`, `created_at`, `updated_at`)
SELECT s.`id`, 'color', 'Red', 'red', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `shops` s
WHERE NOT EXISTS (
  SELECT 1 FROM `variant_options` vo WHERE vo.`shop_id` = s.`id` AND vo.`attribute` = 'color' AND vo.`slug` = 'red'
);

INSERT INTO `variant_options` (`shop_id`, `attribute`, `name`, `slug`, `is_active`, `created_at`, `updated_at`)
SELECT s.`id`, 'color', 'Green', 'green', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `shops` s
WHERE NOT EXISTS (
  SELECT 1 FROM `variant_options` vo WHERE vo.`shop_id` = s.`id` AND vo.`attribute` = 'color' AND vo.`slug` = 'green'
);

INSERT INTO `variant_options` (`shop_id`, `attribute`, `name`, `slug`, `is_active`, `created_at`, `updated_at`)
SELECT s.`id`, 'color', 'Blue', 'blue', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `shops` s
WHERE NOT EXISTS (
  SELECT 1 FROM `variant_options` vo WHERE vo.`shop_id` = s.`id` AND vo.`attribute` = 'color' AND vo.`slug` = 'blue'
);

INSERT INTO `variant_options` (`shop_id`, `attribute`, `name`, `slug`, `is_active`, `created_at`, `updated_at`)
SELECT s.`id`, 'color', 'Black', 'black', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `shops` s
WHERE NOT EXISTS (
  SELECT 1 FROM `variant_options` vo WHERE vo.`shop_id` = s.`id` AND vo.`attribute` = 'color' AND vo.`slug` = 'black'
);
