-- AlterTable (expand-only: existing `images` column stays untouched)
ALTER TABLE `products`
  ADD COLUMN `main_image` VARCHAR(500) NULL,
  ADD COLUMN `gallery_images` JSON NULL;

-- Backfill main_image from images[0]
UPDATE `products`
SET `main_image` = JSON_UNQUOTE(JSON_EXTRACT(`images`, '$[0]'))
WHERE `main_image` IS NULL
  AND JSON_TYPE(`images`) = 'ARRAY'
  AND JSON_LENGTH(`images`) > 0;

-- Backfill gallery_images from images[1..]
UPDATE `products`
SET `gallery_images` = CASE
  WHEN JSON_TYPE(`images`) = 'ARRAY' AND JSON_LENGTH(`images`) > 1
    THEN JSON_REMOVE(`images`, '$[0]')
  ELSE JSON_ARRAY()
END
WHERE `gallery_images` IS NULL;