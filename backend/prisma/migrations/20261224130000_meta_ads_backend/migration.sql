-- CreateTable
CREATE TABLE `meta_ads_settings` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `shop_id` INTEGER NOT NULL,
    `connected` BOOLEAN NOT NULL DEFAULT false,
    `account_name` VARCHAR(150) NOT NULL DEFAULT '',
    `ad_account_id` VARCHAR(80) NOT NULL DEFAULT '',
    `usd_rate` DECIMAL(10, 4) NOT NULL DEFAULT 122.0000,
    `target_real_cpa_bdt` INTEGER NOT NULL DEFAULT 350,
    `sync_frequency` VARCHAR(30) NOT NULL DEFAULT 'hourly',
    `attribution_window` VARCHAR(30) NOT NULL DEFAULT '7d_click_1d_view',
    `last_synced_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `meta_ads_settings_shop_id_key`(`shop_id`),
    PRIMARY KEY (`id`),
    CONSTRAINT `meta_ads_settings_shop_id_fkey` FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `meta_ads_account_limits` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `shop_id` INTEGER NOT NULL,
    `account_name` VARCHAR(150) NOT NULL DEFAULT '',
    `ad_account_id` VARCHAR(80) NOT NULL DEFAULT '',
    `account_health` VARCHAR(20) NOT NULL DEFAULT 'healthy',
    `payment_card_last4` VARCHAR(4) NOT NULL DEFAULT '',
    `daily_spend_limit_usd` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    `monthly_spend_limit_usd` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    `current_daily_spend_usd` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    `current_monthly_spend_usd` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    `max_active_campaigns` INTEGER NOT NULL DEFAULT 10,
    `active_campaigns` INTEGER NOT NULL DEFAULT 0,
    `alerts_enabled` BOOLEAN NOT NULL DEFAULT true,
    `spend_cap_warning_enabled` BOOLEAN NOT NULL DEFAULT true,
    `spend_cap_warning_percent` INTEGER NOT NULL DEFAULT 80,
    `high_return_enabled` BOOLEAN NOT NULL DEFAULT true,
    `high_return_rate_alert_percent` INTEGER NOT NULL DEFAULT 35,
    `high_cpa_enabled` BOOLEAN NOT NULL DEFAULT true,
    `high_real_cpa_alert_bdt` INTEGER NOT NULL DEFAULT 280,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `meta_ads_account_limits_shop_id_key`(`shop_id`),
    PRIMARY KEY (`id`),
    CONSTRAINT `meta_ads_account_limits_shop_id_fkey` FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `meta_ad_campaigns` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `shop_id` INTEGER NOT NULL,
    `external_campaign_id` VARCHAR(100) NULL,
    `name` VARCHAR(200) NOT NULL,
    `objective` VARCHAR(100) NOT NULL DEFAULT 'Sales conversions',
    `status` VARCHAR(20) NOT NULL DEFAULT 'active',
    `verdict` VARCHAR(20) NOT NULL DEFAULT 'watch',
    `spend_usd` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    `clicks` INTEGER NOT NULL DEFAULT 0,
    `ctr` DECIMAL(6, 2) NOT NULL DEFAULT 0.00,
    `orders` INTEGER NOT NULL DEFAULT 0,
    `delivered` INTEGER NOT NULL DEFAULT 0,
    `returned` INTEGER NOT NULL DEFAULT 0,
    `revenue_bdt` INTEGER NOT NULL DEFAULT 0,
    `recommendation` VARCHAR(500) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `meta_ad_campaigns_shop_id_status_idx`(`shop_id`, `status`),
    INDEX `meta_ad_campaigns_shop_id_verdict_idx`(`shop_id`, `verdict`),
    PRIMARY KEY (`id`),
    CONSTRAINT `meta_ad_campaigns_shop_id_fkey` FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `meta_ad_creatives` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `shop_id` INTEGER NOT NULL,
    `campaign_id` INTEGER NULL,
    `title` VARCHAR(200) NOT NULL,
    `format` VARCHAR(30) NOT NULL,
    `campaign_name` VARCHAR(200) NOT NULL DEFAULT '',
    `hook` VARCHAR(500) NOT NULL DEFAULT '',
    `spend_usd` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    `ctr` DECIMAL(6, 2) NOT NULL DEFAULT 0.00,
    `orders` INTEGER NOT NULL DEFAULT 0,
    `delivered` INTEGER NOT NULL DEFAULT 0,
    `status` VARCHAR(20) NOT NULL DEFAULT 'fresh',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `meta_ad_creatives_shop_id_format_idx`(`shop_id`, `format`),
    INDEX `meta_ad_creatives_shop_id_status_idx`(`shop_id`, `status`),
    INDEX `meta_ad_creatives_campaign_id_idx`(`campaign_id`),
    PRIMARY KEY (`id`),
    CONSTRAINT `meta_ad_creatives_shop_id_fkey` FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `meta_ad_creatives_campaign_id_fkey` FOREIGN KEY (`campaign_id`) REFERENCES `meta_ad_campaigns`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `meta_ad_expenses` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `shop_id` INTEGER NOT NULL,
    `campaign_id` INTEGER NULL,
    `expense_date` DATE NOT NULL,
    `campaign_name` VARCHAR(200) NOT NULL,
    `description` VARCHAR(300) NOT NULL DEFAULT '',
    `amount_usd` DECIMAL(12, 2) NOT NULL,
    `category` VARCHAR(20) NOT NULL DEFAULT 'ads_spend',
    `status` VARCHAR(20) NOT NULL DEFAULT 'pending',
    `expense_voucher_id` INTEGER NULL,
    `synced_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `meta_ad_expenses_shop_id_status_expense_date_idx`(`shop_id`, `status`, `expense_date`),
    INDEX `meta_ad_expenses_campaign_id_idx`(`campaign_id`),
    UNIQUE INDEX `meta_ad_expenses_expense_voucher_id_key`(`expense_voucher_id`),
    PRIMARY KEY (`id`),
    CONSTRAINT `meta_ad_expenses_shop_id_fkey` FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `meta_ad_expenses_campaign_id_fkey` FOREIGN KEY (`campaign_id`) REFERENCES `meta_ad_campaigns`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT `meta_ad_expenses_expense_voucher_id_fkey` FOREIGN KEY (`expense_voucher_id`) REFERENCES `expense_vouchers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
