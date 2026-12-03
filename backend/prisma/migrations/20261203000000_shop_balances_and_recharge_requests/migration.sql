-- Separate per-shop balances: general account credit and SMS credit.
ALTER TABLE `shops`
  ADD COLUMN `account_balance` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  ADD COLUMN `sms_balance` DECIMAL(12, 2) NOT NULL DEFAULT 0.00;

-- Shop-submitted recharge proofs reviewed by Super Admin.
CREATE TABLE `recharge_requests` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `shop_id` INTEGER NOT NULL,
    `submitted_by_id` INTEGER NOT NULL,
    `purpose` VARCHAR(20) NOT NULL,
    `method` VARCHAR(20) NOT NULL,
    `account_number` VARCHAR(120) NOT NULL,
    `user_trx_id` VARCHAR(80) NOT NULL,
    `internal_trx_id` VARCHAR(40) NULL,
    `amount` DECIMAL(12, 2) NOT NULL,
    `proof_image_url` VARCHAR(500) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'pending',
    `admin_note` VARCHAR(500) NULL,
    `reviewed_by_id` INTEGER NULL,
    `reviewed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `recharge_requests_internal_trx_id_key`(`internal_trx_id`),
    INDEX `recharge_requests_shop_id_purpose_created_at_idx`(`shop_id`, `purpose`, `created_at`),
    INDEX `recharge_requests_status_purpose_created_at_idx`(`status`, `purpose`, `created_at`),
    INDEX `recharge_requests_user_trx_id_idx`(`user_trx_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `recharge_requests`
  ADD CONSTRAINT `recharge_requests_shop_id_fkey`
  FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`)
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `recharge_requests`
  ADD CONSTRAINT `recharge_requests_submitted_by_id_fkey`
  FOREIGN KEY (`submitted_by_id`) REFERENCES `users`(`id`)
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `recharge_requests`
  ADD CONSTRAINT `recharge_requests_reviewed_by_id_fkey`
  FOREIGN KEY (`reviewed_by_id`) REFERENCES `users`(`id`)
  ON DELETE SET NULL ON UPDATE CASCADE;
