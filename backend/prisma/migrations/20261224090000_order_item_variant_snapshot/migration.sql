-- Additive (#56): nullable variant snapshot on order items.
ALTER TABLE `order_items`
  ADD COLUMN `variant_id` INTEGER NULL,
  ADD COLUMN `variant_size` VARCHAR(80) NULL,
  ADD COLUMN `variant_color` VARCHAR(80) NULL,
  ADD COLUMN `variant_sku` VARCHAR(120) NULL;

CREATE INDEX `order_items_variant_id_idx` ON `order_items`(`variant_id`);

ALTER TABLE `order_items`
  ADD CONSTRAINT `order_items_variant_id_fkey`
  FOREIGN KEY (`variant_id`) REFERENCES `product_variants`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
