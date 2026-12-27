-- CreateTable
CREATE TABLE `platform_oauth_config` (
    `id` INTEGER NOT NULL,
    `public_base_url` VARCHAR(255) NULL,
    `meta_enabled` BOOLEAN NOT NULL DEFAULT false,
    `meta_app_id` VARCHAR(120) NULL,
    `meta_app_secret_encrypted` TEXT NULL,
    `meta_graph_version` VARCHAR(20) NOT NULL DEFAULT 'v21.0',
    `tiktok_enabled` BOOLEAN NOT NULL DEFAULT false,
    `tiktok_client_key` VARCHAR(120) NULL,
    `tiktok_client_secret_encrypted` TEXT NULL,
    `tiktok_scopes` VARCHAR(255) NOT NULL DEFAULT 'user.info.basic',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AlterTable
ALTER TABLE `meta_ads_settings` ADD COLUMN `access_token_encrypted` TEXT NULL,
ADD COLUMN `token_expires_at` DATETIME(3) NULL,
ADD COLUMN `connection_mode` VARCHAR(20) NOT NULL DEFAULT 'manual';

-- AlterTable
ALTER TABLE `inbox_channels` ADD COLUMN `refresh_token_encrypted` TEXT NULL,
ADD COLUMN `token_expires_at` DATETIME(3) NULL,
ADD COLUMN `connection_mode` VARCHAR(20) NOT NULL DEFAULT 'manual',
ADD COLUMN `metadata_json` JSON NULL;

-- CreateTable
CREATE TABLE `oauth_sessions` (
    `id` CHAR(36) NOT NULL,
    `shop_id` INTEGER NOT NULL,
    `user_id` INTEGER NOT NULL,
    `provider` VARCHAR(20) NOT NULL,
    `target` VARCHAR(30) NOT NULL,
    `state_hash` CHAR(64) NOT NULL,
    `status` VARCHAR(25) NOT NULL DEFAULT 'pending_callback',
    `access_token_encrypted` TEXT NULL,
    `refresh_token_encrypted` TEXT NULL,
    `token_expires_at` DATETIME(3) NULL,
    `candidates_json` JSON NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `oauth_sessions_state_hash_key`(`state_hash`),
    INDEX `oauth_sessions_shop_id_status_idx`(`shop_id`, `status`),
    INDEX `oauth_sessions_expires_at_idx`(`expires_at`),
    PRIMARY KEY (`id`),
    CONSTRAINT `oauth_sessions_shop_id_fkey` FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `oauth_sessions_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
