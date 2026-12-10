-- Add shop-owned landing pages and optional landing page attribution on orders.
CREATE TABLE `landing_pages` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `shop_id` INT NOT NULL,
  `product_id` INT NULL,
  `title` VARCHAR(150) NOT NULL,
  `template` VARCHAR(40) NOT NULL DEFAULT 'classic-cod',
  `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
  `is_primary` BOOLEAN NOT NULL DEFAULT false,
  `config` JSON NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

  INDEX `landing_pages_shop_id_status_is_primary_idx`(`shop_id`, `status`, `is_primary`),
  INDEX `landing_pages_product_id_idx`(`product_id`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `orders`
  ADD COLUMN `landing_page_id` INT NULL;

CREATE INDEX `orders_shop_id_landing_page_id_idx` ON `orders`(`shop_id`, `landing_page_id`);

ALTER TABLE `landing_pages`
  ADD CONSTRAINT `landing_pages_shop_id_fkey`
  FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `landing_pages`
  ADD CONSTRAINT `landing_pages_product_id_fkey`
  FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `orders`
  ADD CONSTRAINT `orders_landing_page_id_fkey`
  FOREIGN KEY (`landing_page_id`) REFERENCES `landing_pages`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
