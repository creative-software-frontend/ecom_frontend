/*
  Multi-tenant settings migration (MariaDB/MySQL).

  Existing singleton rows (id=1) and banners are backfilled to the default
  shop before the columns become NOT NULL / UNIQUE / foreign keys.
  Step 1: nullable columns. Step 2: backfill. Step 3: constraints.
*/

-- Step 1: add nullable shop_id columns
ALTER TABLE `banners` ADD COLUMN `shop_id` INTEGER NULL;
ALTER TABLE `order_settings` ADD COLUMN `shop_id` INTEGER NULL;
ALTER TABLE `store_settings` ADD COLUMN `shop_id` INTEGER NULL;
ALTER TABLE `storefront_settings` ADD COLUMN `shop_id` INTEGER NULL;

-- Step 2: resolve the default shop (legacy singleton owner)
SET @default_shop_id = COALESCE((SELECT id FROM shops WHERE slug = 'power-zenox' LIMIT 1), (SELECT id FROM shops ORDER BY id ASC LIMIT 1));

-- Backfill only when a shop exists to own the rows
UPDATE `banners`
SET `shop_id` = @default_shop_id
WHERE `shop_id` IS NULL AND @default_shop_id IS NOT NULL;

UPDATE `order_settings`
SET `shop_id` = @default_shop_id
WHERE `shop_id` IS NULL AND @default_shop_id IS NOT NULL;

UPDATE `store_settings`
SET `shop_id` = @default_shop_id
WHERE `shop_id` IS NULL AND @default_shop_id IS NOT NULL;

UPDATE `storefront_settings`
SET `shop_id` = @default_shop_id
WHERE `shop_id` IS NULL AND @default_shop_id IS NOT NULL;

-- If there are no shops at all, unowned rows cannot satisfy NOT NULL + FK.
DELETE FROM `banners` WHERE `shop_id` IS NULL AND @default_shop_id IS NULL;
DELETE FROM `order_settings` WHERE `shop_id` IS NULL AND @default_shop_id IS NULL;
DELETE FROM `store_settings` WHERE `shop_id` IS NULL AND @default_shop_id IS NULL;
DELETE FROM `storefront_settings` WHERE `shop_id` IS NULL AND @default_shop_id IS NULL;

-- Step 3: enforce NOT NULL, auto-increment ids, indexes and foreign keys
DROP INDEX `banners_is_active_position_idx` ON `banners`;

-- AlterTable
ALTER TABLE `banners` MODIFY `shop_id` INTEGER NOT NULL;

-- AlterTable
ALTER TABLE `order_settings` MODIFY `shop_id` INTEGER NOT NULL,
    MODIFY `id` INTEGER NOT NULL AUTO_INCREMENT;

-- AlterTable
ALTER TABLE `store_settings` MODIFY `shop_id` INTEGER NOT NULL,
    MODIFY `id` INTEGER NOT NULL AUTO_INCREMENT;

-- AlterTable
ALTER TABLE `storefront_settings` MODIFY `shop_id` INTEGER NOT NULL,
    MODIFY `id` INTEGER NOT NULL AUTO_INCREMENT;

-- CreateIndex
CREATE INDEX `banners_shop_id_is_active_position_idx` ON `banners`(`shop_id`, `is_active`, `position`);

-- CreateIndex
CREATE UNIQUE INDEX `order_settings_shop_id_key` ON `order_settings`(`shop_id`);

-- CreateIndex
CREATE UNIQUE INDEX `store_settings_shop_id_key` ON `store_settings`(`shop_id`);

-- CreateIndex
CREATE UNIQUE INDEX `storefront_settings_shop_id_key` ON `storefront_settings`(`shop_id`);

-- AddForeignKey
ALTER TABLE `store_settings` ADD CONSTRAINT `store_settings_shop_id_fkey` FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `storefront_settings` ADD CONSTRAINT `storefront_settings_shop_id_fkey` FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_settings` ADD CONSTRAINT `order_settings_shop_id_fkey` FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `banners` ADD CONSTRAINT `banners_shop_id_fkey` FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
