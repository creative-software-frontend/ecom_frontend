-- Add shop-owned expense heads and vouchers (additive, idempotent starter head seeds).

CREATE TABLE IF NOT EXISTS `expense_heads` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `shop_id` INT NOT NULL,
  `title` VARCHAR(120) NOT NULL,
  `description` VARCHAR(500) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

  INDEX `expense_heads_shop_id_created_at_idx`(`shop_id`, `created_at`),
  UNIQUE INDEX `expense_heads_shop_id_title_key`(`shop_id`, `title`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `expense_vouchers` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `shop_id` INT NOT NULL,
  `head_id` INT NOT NULL,
  `created_by_id` INT NULL,
  `expense_date` DATE NOT NULL,
  `amount` DECIMAL(12, 2) NOT NULL,
  `details` VARCHAR(500) NOT NULL,
  `attachment_url` VARCHAR(500) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

  INDEX `expense_vouchers_shop_id_expense_date_idx`(`shop_id`, `expense_date`),
  INDEX `expense_vouchers_shop_id_head_id_idx`(`shop_id`, `head_id`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `expense_heads`
  ADD CONSTRAINT `expense_heads_shop_id_fkey`
  FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `expense_vouchers`
  ADD CONSTRAINT `expense_vouchers_shop_id_fkey`
  FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `expense_vouchers`
  ADD CONSTRAINT `expense_vouchers_head_id_fkey`
  FOREIGN KEY (`head_id`) REFERENCES `expense_heads`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `expense_vouchers`
  ADD CONSTRAINT `expense_vouchers_created_by_id_fkey`
  FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Seed starter heads for all existing shops (idempotent). No voucher seeds.
INSERT INTO `expense_heads` (`shop_id`, `title`, `description`, `created_at`, `updated_at`)
SELECT s.`id`, 'Rent', 'Shop rent and related facility charges.', CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `shops` s
WHERE NOT EXISTS (
  SELECT 1 FROM `expense_heads` eh WHERE eh.`shop_id` = s.`id` AND eh.`title` = 'Rent'
);

INSERT INTO `expense_heads` (`shop_id`, `title`, `description`, `created_at`, `updated_at`)
SELECT s.`id`, 'Utilities', 'Electricity, internet, and utility bills.', CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `shops` s
WHERE NOT EXISTS (
  SELECT 1 FROM `expense_heads` eh WHERE eh.`shop_id` = s.`id` AND eh.`title` = 'Utilities'
);

INSERT INTO `expense_heads` (`shop_id`, `title`, `description`, `created_at`, `updated_at`)
SELECT s.`id`, 'Marketing', 'Ad spend and promotional campaign costs.', CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `shops` s
WHERE NOT EXISTS (
  SELECT 1 FROM `expense_heads` eh WHERE eh.`shop_id` = s.`id` AND eh.`title` = 'Marketing'
);
