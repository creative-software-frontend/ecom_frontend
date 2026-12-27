-- Multi-tenant marketing settings: move from platform singleton (id=1) to per-shop rows.
-- Safe/idempotent-ish for existing singleton data.

-- 1) Add columns as nullable/defaulted so existing rows remain valid.
ALTER TABLE `marketing_settings`
  ADD COLUMN `shop_id` INT NULL,
  ADD COLUMN `is_locked` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `gtm_enabled` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `gtm_container_id` VARCHAR(191) NULL;

-- 2) Backfill shop_id from the default shop (power-zenox) or first shop.
UPDATE `marketing_settings` ms
SET ms.`shop_id` = (
  SELECT s.`id`
  FROM `shops` s
  WHERE s.`slug` = 'power-zenox' OR s.`name` = 'Power Zenox'
  ORDER BY s.`id` ASC
  LIMIT 1
)
WHERE ms.`shop_id` IS NULL;

UPDATE `marketing_settings` ms
SET ms.`shop_id` = (
  SELECT s.`id`
  FROM `shops` s
  ORDER BY s.`id` ASC
  LIMIT 1
)
WHERE ms.`shop_id` IS NULL;

-- 3) Remove orphan rows if no shop exists (cannot satisfy NOT NULL + FK).
DELETE FROM `marketing_settings` WHERE `shop_id` IS NULL;

-- 3b) Defensive dedupe: keep lowest id per shop before unique constraint.
DELETE ms1 FROM `marketing_settings` ms1
INNER JOIN `marketing_settings` ms2
  ON ms1.`shop_id` = ms2.`shop_id` AND ms1.`id` > ms2.`id`;

-- 4) Enforce per-shop ownership.
ALTER TABLE `marketing_settings`
  MODIFY `shop_id` INT NOT NULL;

-- 5) Convert id from fixed-default singleton PK to autoincrement PK.
ALTER TABLE `marketing_settings`
  MODIFY `id` INT NOT NULL AUTO_INCREMENT;

-- 6) One marketing settings row per shop.
CREATE UNIQUE INDEX `marketing_settings_shop_id_key` ON `marketing_settings`(`shop_id`);

-- 7) FK with cascade delete.
ALTER TABLE `marketing_settings`
  ADD CONSTRAINT `marketing_settings_shop_id_fkey`
  FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`)
  ON DELETE CASCADE ON UPDATE CASCADE;
