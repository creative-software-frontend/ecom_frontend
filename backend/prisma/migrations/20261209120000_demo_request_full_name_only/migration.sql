-- Consolidate demo request names onto a single required `full_name` column.
-- Existing rows keep their display name; new rows must always send `fullName`.

-- 1) Backfill `full_name` from the legacy first/last name columns.
UPDATE `demo_requests`
SET `full_name` = TRIM(
  CONCAT_WS(
    ' ',
    NULLIF(TRIM(`first_name`), ''),
    NULLIF(TRIM(`last_name`), '')
  )
)
WHERE `full_name` IS NULL OR TRIM(`full_name`) = '';

-- 2) Safety net: the NOT NULL alter below must never fail. A lead with no
--    usable name at all falls back to its (already required) email value.
UPDATE `demo_requests`
SET `full_name` = LEFT(`email`, 150)
WHERE `full_name` IS NULL OR TRIM(`full_name`) = '';

-- 3) Make `full_name` required.
ALTER TABLE `demo_requests`
  MODIFY COLUMN `full_name` VARCHAR(150) NOT NULL;

-- 4) Drop the legacy name columns.
ALTER TABLE `demo_requests`
  DROP COLUMN `first_name`,
  DROP COLUMN `last_name`;
