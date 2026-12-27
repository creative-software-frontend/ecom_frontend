-- Add per-shop sequential order number counter.
ALTER TABLE `shops` ADD COLUMN `last_order_seq` INT NOT NULL DEFAULT 0;
