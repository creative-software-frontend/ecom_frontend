-- CreateTable
CREATE TABLE `sms_gateway_accounts` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `shop_id` INTEGER NOT NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT false,
    `is_locked` BOOLEAN NOT NULL DEFAULT false,
    `endpoint_url` VARCHAR(500) NULL,
    `api_key` TEXT NULL,
    `sender_id` VARCHAR(120) NULL,
    `auth_header` VARCHAR(30) NOT NULL DEFAULT 'bearer',
    `status` VARCHAR(20) NOT NULL DEFAULT 'not_connected',
    `status_message` VARCHAR(255) NULL,
    `tested_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `sms_gateway_accounts_shop_id_key`(`shop_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `sms_gateway_accounts` ADD CONSTRAINT `sms_gateway_accounts_shop_id_fkey` FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
