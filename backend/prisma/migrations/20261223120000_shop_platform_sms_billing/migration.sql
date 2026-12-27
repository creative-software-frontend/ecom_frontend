-- Additive: platform SMS billing controls + per-log billing metadata.
ALTER TABLE `platform_sms_config`
  ADD COLUMN `shop_sms_enabled` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `sms_rate_per_part` DECIMAL(10, 2) NOT NULL DEFAULT 0.50;

ALTER TABLE `sms_gateway_accounts`
  ADD COLUMN `sms_mode` VARCHAR(20) NOT NULL DEFAULT 'own_gateway';

ALTER TABLE `sms_logs`
  ADD COLUMN `provider_mode` VARCHAR(20) NOT NULL DEFAULT 'own_gateway',
  ADD COLUMN `sms_parts` INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN `cost` DECIMAL(10, 2) NOT NULL DEFAULT 0.00;
