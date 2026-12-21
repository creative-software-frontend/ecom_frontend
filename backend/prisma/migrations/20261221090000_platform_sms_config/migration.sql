-- CreateTable
CREATE TABLE `platform_sms_config` (
    `id` INTEGER NOT NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT false,
    `endpoint_url` VARCHAR(500) NULL,
    `api_key` TEXT NULL,
    `secret_key` TEXT NULL,
    `sender_id` VARCHAR(120) NULL,
    `auth_header` VARCHAR(30) NOT NULL DEFAULT 'bearer',
    `request_config` JSON NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'not_connected',
    `status_message` VARCHAR(255) NULL,
    `tested_at` DATETIME(3) NULL,
    `register_otp_enabled` BOOLEAN NOT NULL DEFAULT false,
    `login_otp_enabled` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
