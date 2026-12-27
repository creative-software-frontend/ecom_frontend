-- Per-status order SMS configuration on the existing settings row.
ALTER TABLE `order_settings`
  ADD COLUMN `status_sms` JSON NULL;

-- One row per attempted SMS. Secrets are never stored here.
CREATE TABLE `sms_logs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `shop_id` INTEGER NOT NULL,
    `order_id` INTEGER NULL,
    `event` VARCHAR(40) NOT NULL,
    `title` VARCHAR(180) NOT NULL,
    `mobile` VARCHAR(32) NOT NULL,
    `message` TEXT NOT NULL,
    `status` VARCHAR(20) NOT NULL,
    `error_message` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `sms_logs_shop_id_created_at_idx`(`shop_id`, `created_at`),
    INDEX `sms_logs_order_id_idx`(`order_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Shop cascade delete; deleting an order keeps the audit log (order_id = NULL).
ALTER TABLE `sms_logs`
  ADD CONSTRAINT `sms_logs_shop_id_fkey`
  FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`)
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `sms_logs`
  ADD CONSTRAINT `sms_logs_order_id_fkey`
  FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`)
  ON DELETE SET NULL ON UPDATE CASCADE;
