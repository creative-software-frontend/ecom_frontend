ALTER TABLE `sms_gateway_accounts`
  ADD COLUMN `secret_key` TEXT NULL,
  ADD COLUMN `request_config` JSON NULL;
