-- Shop ownership KYC (additive). One row per shop; documents are stored
-- outside the public /uploads tree by the application, not in this table.

CREATE TABLE IF NOT EXISTS `shop_ownerships` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `shop_id` INT NOT NULL,
  `status` VARCHAR(20) NOT NULL DEFAULT 'unverified',
  `profile_photo_key` VARCHAR(120) NULL,
  `nid_front_key` VARCHAR(120) NULL,
  `nid_back_key` VARCHAR(120) NULL,
  `full_name` VARCHAR(120) NULL,
  `nid_number` VARCHAR(20) NULL,
  `date_of_birth` VARCHAR(10) NULL,
  `father_or_husband_name` VARCHAR(120) NULL,
  `mother_name` VARCHAR(120) NULL,
  `address` VARCHAR(300) NULL,
  `admin_note` VARCHAR(500) NULL,
  `submitted_by_id` INT NULL,
  `submitted_at` DATETIME(3) NULL,
  `reviewed_by_id` INT NULL,
  `reviewed_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

  UNIQUE INDEX `shop_ownerships_shop_id_key`(`shop_id`),
  INDEX `shop_ownerships_status_submitted_at_idx`(`status`, `submitted_at`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `shop_ownerships`
  ADD CONSTRAINT `shop_ownerships_shop_id_fkey`
  FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `shop_ownerships`
  ADD CONSTRAINT `shop_ownerships_submitted_by_id_fkey`
  FOREIGN KEY (`submitted_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `shop_ownerships`
  ADD CONSTRAINT `shop_ownerships_reviewed_by_id_fkey`
  FOREIGN KEY (`reviewed_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
