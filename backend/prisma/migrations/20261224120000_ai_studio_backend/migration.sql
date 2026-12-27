-- CreateTable
CREATE TABLE `ai_studio_settings` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `shop_id` INTEGER NOT NULL,
    `voice_description` TEXT NOT NULL DEFAULT 'Polite, short sentences, friendly tone for COD shoppers.',
    `avoid_words` VARCHAR(500) NOT NULL DEFAULT '',
    `default_language` VARCHAR(20) NOT NULL DEFAULT 'bangla_english',
    `default_tone` VARCHAR(20) NOT NULL DEFAULT 'friendly',
    `prepare_ideas_nightly` BOOLEAN NOT NULL DEFAULT true,
    `notify_ideas_ready` BOOLEAN NOT NULL DEFAULT true,
    `auto_write_top_copies` BOOLEAN NOT NULL DEFAULT false,
    `daily_limit` INTEGER NOT NULL DEFAULT 40,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ai_studio_settings_shop_id_key`(`shop_id`),
    PRIMARY KEY (`id`),
    CONSTRAINT `ai_studio_settings_shop_id_fkey` FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_content_items` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `shop_id` INTEGER NOT NULL,
    `product_id` INTEGER NULL,
    `product_name` VARCHAR(200) NOT NULL,
    `mode` VARCHAR(20) NOT NULL,
    `angle` VARCHAR(30) NOT NULL,
    `language` VARCHAR(20) NOT NULL,
    `tone` VARCHAR(20) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `body` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ai_content_items_shop_id_mode_created_at_idx`(`shop_id`, `mode`, `created_at`),
    INDEX `ai_content_items_product_id_idx`(`product_id`),
    PRIMARY KEY (`id`),
    CONSTRAINT `ai_content_items_shop_id_fkey` FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `ai_content_items_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_generation_usages` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `shop_id` INTEGER NOT NULL,
    `usage_date` VARCHAR(10) NOT NULL,
    `used_count` INTEGER NOT NULL DEFAULT 0,
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ai_generation_usages_shop_id_usage_date_key`(`shop_id`, `usage_date`),
    PRIMARY KEY (`id`),
    CONSTRAINT `ai_generation_usages_shop_id_fkey` FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_idea_dismissals` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `shop_id` INTEGER NOT NULL,
    `idea_key` VARCHAR(120) NOT NULL,
    `dismissed_date` VARCHAR(10) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ai_idea_dismissals_shop_id_dismissed_date_idx`(`shop_id`, `dismissed_date`),
    UNIQUE INDEX `ai_idea_dismissals_shop_id_idea_key_dismissed_date_key`(`shop_id`, `idea_key`, `dismissed_date`),
    PRIMARY KEY (`id`),
    CONSTRAINT `ai_idea_dismissals_shop_id_fkey` FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
