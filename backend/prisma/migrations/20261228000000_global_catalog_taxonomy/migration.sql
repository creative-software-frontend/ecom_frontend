-- CreateTable
CREATE TABLE `global_brands` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `logo_url` TEXT NULL,
    `description` TEXT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `global_brands_slug_key`(`slug`),
    INDEX `global_brands_is_active_idx`(`is_active`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `global_categories` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `parent_id` INTEGER NULL,
    `name` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `global_categories_slug_key`(`slug`),
    INDEX `global_categories_parent_id_is_active_idx`(`parent_id`, `is_active`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `global_product_sections` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `global_product_sections_slug_key`(`slug`),
    INDEX `global_product_sections_is_active_idx`(`is_active`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `global_categories` ADD CONSTRAINT `global_categories_parent_id_fkey` FOREIGN KEY (`parent_id`) REFERENCES `global_categories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Seed default global sections (Option 2B)
INSERT IGNORE INTO `global_product_sections` (`name`, `slug`, `is_active`, `created_at`, `updated_at`)
VALUES
  ('Flash Sale', 'flash-sale', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('New Arrivals', 'new-arrivals', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('Featured Products', 'featured-products', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('Upcoming Products', 'upcoming-products', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3));