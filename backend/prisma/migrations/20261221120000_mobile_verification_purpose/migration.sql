-- Additive migration #54: separate registration and login OTP challenges so
-- a code issued for one purpose can never be replayed against the other.
ALTER TABLE `mobile_verifications` ADD COLUMN `purpose` VARCHAR(20) NOT NULL DEFAULT 'register';

CREATE INDEX `mobile_verifications_mobile_purpose_created_at_idx` ON `mobile_verifications`(`mobile`, `purpose`, `created_at`);
