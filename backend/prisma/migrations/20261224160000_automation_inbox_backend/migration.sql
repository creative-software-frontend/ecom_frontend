-- CreateTable
CREATE TABLE `inbox_channels` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `shop_id` INTEGER NOT NULL,
    `type` VARCHAR(20) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `handle` VARCHAR(150) NOT NULL,
    `external_id` VARCHAR(150) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'connected',
    `access_token_encrypted` TEXT NULL,
    `webhook_url` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `inbox_channels_shop_id_type_idx`(`shop_id`, `type`),
    INDEX `inbox_channels_shop_id_status_idx`(`shop_id`, `status`),
    PRIMARY KEY (`id`),
    CONSTRAINT `inbox_channels_shop_id_fkey` FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `inbox_conversations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `shop_id` INTEGER NOT NULL,
    `channel_id` INTEGER NOT NULL,
    `channel_type` VARCHAR(20) NOT NULL,
    `customer_name` VARCHAR(150) NOT NULL,
    `customer_handle` VARCHAR(150) NULL,
    `customer_phone` VARCHAR(32) NULL,
    `preview` VARCHAR(300) NOT NULL DEFAULT '',
    `status` VARCHAR(20) NOT NULL DEFAULT 'open',
    `unread_count` INTEGER NOT NULL DEFAULT 0,
    `assigned_user_id` INTEGER NULL,
    `ai_handled` BOOLEAN NOT NULL DEFAULT false,
    `first_response_at` DATETIME(3) NULL,
    `last_message_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `inbox_conversations_shop_id_status_last_message_at_idx`(`shop_id`, `status`, `last_message_at`),
    INDEX `inbox_conversations_shop_id_channel_type_idx`(`shop_id`, `channel_type`),
    INDEX `inbox_conversations_channel_id_idx`(`channel_id`),
    INDEX `inbox_conversations_assigned_user_id_idx`(`assigned_user_id`),
    PRIMARY KEY (`id`),
    CONSTRAINT `inbox_conversations_shop_id_fkey` FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `inbox_conversations_channel_id_fkey` FOREIGN KEY (`channel_id`) REFERENCES `inbox_channels`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `inbox_conversations_assigned_user_id_fkey` FOREIGN KEY (`assigned_user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `inbox_messages` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `shop_id` INTEGER NOT NULL,
    `conversation_id` INTEGER NOT NULL,
    `sender_type` VARCHAR(20) NOT NULL,
    `sender_user_id` INTEGER NULL,
    `body` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `inbox_messages_shop_id_conversation_id_created_at_idx`(`shop_id`, `conversation_id`, `created_at`),
    INDEX `inbox_messages_conversation_id_idx`(`conversation_id`),
    INDEX `inbox_messages_sender_user_id_idx`(`sender_user_id`),
    PRIMARY KEY (`id`),
    CONSTRAINT `inbox_messages_shop_id_fkey` FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `inbox_messages_conversation_id_fkey` FOREIGN KEY (`conversation_id`) REFERENCES `inbox_conversations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `inbox_messages_sender_user_id_fkey` FOREIGN KEY (`sender_user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `inbox_ai_agents` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `shop_id` INTEGER NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `channels_json` JSON NOT NULL,
    `language` VARCHAR(30) NOT NULL DEFAULT 'English',
    `tone` VARCHAR(30) NOT NULL DEFAULT 'Friendly',
    `prompt` TEXT NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `inbox_ai_agents_shop_id_active_idx`(`shop_id`, `active`),
    PRIMARY KEY (`id`),
    CONSTRAINT `inbox_ai_agents_shop_id_fkey` FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `inbox_teams` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `shop_id` INTEGER NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `notify_on_assign` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `inbox_teams_shop_id_idx`(`shop_id`),
    PRIMARY KEY (`id`),
    CONSTRAINT `inbox_teams_shop_id_fkey` FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `inbox_team_members` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `shop_id` INTEGER NOT NULL,
    `team_id` INTEGER NOT NULL,
    `user_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `inbox_team_members_team_id_user_id_key`(`team_id`, `user_id`),
    INDEX `inbox_team_members_shop_id_user_id_idx`(`shop_id`, `user_id`),
    PRIMARY KEY (`id`),
    CONSTRAINT `inbox_team_members_shop_id_fkey` FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `inbox_team_members_team_id_fkey` FOREIGN KEY (`team_id`) REFERENCES `inbox_teams`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `inbox_team_members_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `inbox_team_channels` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `shop_id` INTEGER NOT NULL,
    `team_id` INTEGER NOT NULL,
    `channel_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `inbox_team_channels_team_id_channel_id_key`(`team_id`, `channel_id`),
    INDEX `inbox_team_channels_shop_id_channel_id_idx`(`shop_id`, `channel_id`),
    PRIMARY KEY (`id`),
    CONSTRAINT `inbox_team_channels_shop_id_fkey` FOREIGN KEY (`shop_id`) REFERENCES `shops`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `inbox_team_channels_team_id_fkey` FOREIGN KEY (`team_id`) REFERENCES `inbox_teams`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `inbox_team_channels_channel_id_fkey` FOREIGN KEY (`channel_id`) REFERENCES `inbox_channels`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
