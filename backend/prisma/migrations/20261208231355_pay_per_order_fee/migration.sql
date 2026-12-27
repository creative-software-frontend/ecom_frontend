-- Add per-shop order fee setting and per-order fee snapshot.
ALTER TABLE `shops`
  ADD COLUMN `order_fee` DECIMAL(10, 2) NOT NULL DEFAULT 2.00;

ALTER TABLE `orders`
  ADD COLUMN `order_fee` DECIMAL(10, 2) NOT NULL DEFAULT 0.00;
