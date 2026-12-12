-- Add hashed external-shop API key storage and non-unique external order references.

ALTER TABLE `shops`
  ADD COLUMN `api_key_hash` CHAR(64) NULL,
  ADD COLUMN `api_key_preview` VARCHAR(24) NULL,
  ADD COLUMN `api_key_updated_at` DATETIME(3) NULL;

CREATE UNIQUE INDEX `shops_api_key_hash_key` ON `shops`(`api_key_hash`);

ALTER TABLE `orders`
  ADD COLUMN `external_order_id` VARCHAR(100) NULL,
  ADD COLUMN `external_remark` VARCHAR(255) NULL;

CREATE INDEX `orders_shop_id_external_order_id_idx` ON `orders`(`shop_id`, `external_order_id`);
