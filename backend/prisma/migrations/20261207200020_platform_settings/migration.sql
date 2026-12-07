CREATE TABLE `platform_settings` (
    `id` INT NOT NULL,
    `company_name` VARCHAR(120) NOT NULL DEFAULT 'DZKOM',
    `tagline` VARCHAR(200) NOT NULL DEFAULT 'Smart Order Management',
    `logo_url` VARCHAR(500) NULL,
    `hotline` VARCHAR(40) NOT NULL DEFAULT '01891614300',
    `whatsapp_number` VARCHAR(40) NOT NULL DEFAULT '8801891614300',
    `support_hours` VARCHAR(80) NOT NULL DEFAULT '9 AM – 10 PM',
    `support_email` VARCHAR(160) NOT NULL DEFAULT 'hello@dzkom.com',
    `office_address` VARCHAR(300) NOT NULL DEFAULT 'Level 5, Gulshan Avenue, Dhaka 1212, Bangladesh',
    `facebook_url` VARCHAR(500) NULL,
    `x_url` VARCHAR(500) NULL,
    `linkedin_url` VARCHAR(500) NULL,
    `instagram_url` VARCHAR(500) NULL,
    `youtube_url` VARCHAR(500) NULL,
    `copyright_text` VARCHAR(200) NULL,
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
