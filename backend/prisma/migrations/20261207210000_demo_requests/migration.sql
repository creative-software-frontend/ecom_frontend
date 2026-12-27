-- Public homepage demo requests, reviewed by Super Admin.
CREATE TABLE `demo_requests` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `first_name` VARCHAR(80) NOT NULL,
    `last_name` VARCHAR(80) NULL,
    `email` VARCHAR(160) NOT NULL,
    `phone` VARCHAR(40) NOT NULL,
    `company` VARCHAR(120) NOT NULL,
    `company_size` VARCHAR(60) NULL,
    `service` VARCHAR(120) NULL,
    `message` TEXT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'new',
    `admin_note` VARCHAR(500) NULL,
    `ip_address` VARCHAR(64) NULL,
    `reviewed_by_id` INTEGER NULL,
    `reviewed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `demo_requests_status_created_at_idx`(`status`, `created_at`),
    INDEX `demo_requests_email_status_created_at_idx`(`email`, `status`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `demo_requests`
  ADD CONSTRAINT `demo_requests_reviewed_by_id_fkey`
  FOREIGN KEY (`reviewed_by_id`) REFERENCES `users`(`id`)
  ON DELETE SET NULL ON UPDATE CASCADE;
