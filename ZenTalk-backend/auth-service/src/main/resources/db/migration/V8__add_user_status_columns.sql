-- These columns were earlier created by Hibernate only. Add them when missing,
-- so a brand-new database and an existing database end up the same.
SET @s = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE users ADD COLUMN active BIT(1) NOT NULL DEFAULT b''1''', 'DO 0')
          FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'active');
PREPARE q FROM @s; EXECUTE q; DEALLOCATE PREPARE q;

SET @s = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE users ADD COLUMN rate_tier VARCHAR(20) NOT NULL DEFAULT ''A''', 'DO 0')
          FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'rate_tier');
PREPARE q FROM @s; EXECUTE q; DEALLOCATE PREPARE q;

-- Users that existed before the column was added got 0. Nothing in the app deactivates users.
UPDATE users SET active = b'1' WHERE active = b'0';
UPDATE users SET rate_tier = 'A' WHERE rate_tier IS NULL OR rate_tier = '';
