-- Add DB-level uniqueness for active (pending/approved) recharge TrxIDs.
-- Rejected rows keep active_trx_id NULL so the same TrxID can be retried.
ALTER TABLE `recharge_requests`
  ADD COLUMN `active_trx_id` VARCHAR(80) NULL;

UPDATE `recharge_requests`
SET `active_trx_id` = `user_trx_id`
WHERE `status` IN ('pending', 'approved');

CREATE UNIQUE INDEX `recharge_requests_active_trx_id_key` ON `recharge_requests`(`active_trx_id`);
