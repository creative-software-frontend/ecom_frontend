-- Demo request lead form upgrades: full name, country + WhatsApp details.
ALTER TABLE `demo_requests`
  ADD COLUMN `full_name` VARCHAR(150) NULL,
  ADD COLUMN `country_code` VARCHAR(10) NULL,
  ADD COLUMN `country_name` VARCHAR(80) NULL,
  ADD COLUMN `whatsapp` VARCHAR(40) NULL;
