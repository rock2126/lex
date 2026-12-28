-- Apply after V20261228_01__blade_crm_parity.sql. Preserve existing keys on repeated runs.

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'blade_manager_api_key' AND column_name = 'default_account_group'
), 'SELECT 1', 'ALTER TABLE blade_manager_api_key ADD COLUMN default_account_group VARCHAR(512) NULL');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'blade_manager_api_key' AND column_name = 'trade_instructions_json'
), 'SELECT 1', 'ALTER TABLE blade_manager_api_key ADD COLUMN trade_instructions_json JSON NULL');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'blade_manager_api_key' AND column_name = 'order_types_json'
), 'SELECT 1', 'ALTER TABLE blade_manager_api_key ADD COLUMN order_types_json JSON NULL');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'blade_manager_api_key' AND column_name = 'allow_create_account'
), 'SELECT 1', 'ALTER TABLE blade_manager_api_key ADD COLUMN allow_create_account TINYINT(1) NOT NULL DEFAULT 0');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'blade_manager_api_key' AND column_name = 'active_key_name'
), 'SELECT 1', 'ALTER TABLE blade_manager_api_key ADD COLUMN active_key_name VARCHAR(256) GENERATED ALWAYS AS (IF(is_deleted = 0, name, NULL)) VIRTUAL');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Existing duplicate active names within a tenant must be resolved before enabling uniqueness.
SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.statistics
  WHERE table_schema = DATABASE() AND table_name = 'blade_manager_api_key' AND index_name = 'uk_api_key_active_name'
), 'SELECT 1', 'ALTER TABLE blade_manager_api_key ADD UNIQUE KEY uk_api_key_active_name (tenant_id, active_key_name)');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
