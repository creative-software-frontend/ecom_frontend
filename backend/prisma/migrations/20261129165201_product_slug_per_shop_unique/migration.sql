/*
  Warnings:

  - A unique constraint covering the columns `[shop_id,slug]` on the table `products` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX `products_slug_key` ON `products`;

-- CreateIndex
CREATE INDEX `products_slug_idx` ON `products`(`slug`);

-- CreateIndex
CREATE UNIQUE INDEX `products_shop_id_slug_key` ON `products`(`shop_id`, `slug`);
