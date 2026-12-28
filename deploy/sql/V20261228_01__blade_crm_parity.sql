-- VTS CRM Manager Wave 3 Parity Tables (blade-system & blade-resource)
-- Safe idempotent DDL migration with tenant isolation, logical delete, audit columns, and indexes.

SET NAMES utf8mb4;

-- 1. Firewall Rules (blade-system)
CREATE TABLE IF NOT EXISTS `blade_firewall_rule` (
  `id` bigint NOT NULL COMMENT 'Primary key (Snowflake ID)',
  `tenant_id` varchar(12) NOT NULL DEFAULT '000000' COMMENT 'Tenant ID',
  `action` varchar(32) NOT NULL COMMENT 'ALLOW | DENY | ALWAYS_ALLOW',
  `scope` varchar(16) NOT NULL COMMENT 'CLIENT | ADMIN | ALL',
  `ip_expression` varchar(128) NOT NULL COMMENT 'Single IPv4, CIDR, or last-octet range',
  `remark` varchar(256) DEFAULT NULL COMMENT 'Rule remark',
  `enabled` tinyint(1) NOT NULL DEFAULT 1 COMMENT 'Whether rule is enabled (1=true, 0=false)',
  `rule_status` varchar(32) NOT NULL DEFAULT 'PENDING_ADD' COMMENT 'ACTIVE | PENDING_ADD | PENDING_UPDATE | PENDING_DELETE',
  `prev_action` varchar(32) DEFAULT NULL COMMENT 'Snapshot action prior to pending draft',
  `prev_scope` varchar(16) DEFAULT NULL COMMENT 'Snapshot scope prior to pending draft',
  `prev_ip_expression` varchar(128) DEFAULT NULL COMMENT 'Snapshot IP expression prior to pending draft',
  `prev_remark` varchar(256) DEFAULT NULL COMMENT 'Snapshot remark prior to pending draft',
  `prev_enabled` tinyint(1) DEFAULT NULL COMMENT 'Snapshot enabled flag prior to pending draft',
  `created_by_name` varchar(64) DEFAULT NULL COMMENT 'Creator display name',
  `updated_by_name` varchar(64) DEFAULT NULL COMMENT 'Updater display name',
  `create_user` bigint DEFAULT NULL COMMENT 'Creator user ID',
  `create_dept` bigint DEFAULT NULL COMMENT 'Creator dept ID',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Creation time',
  `update_user` bigint DEFAULT NULL COMMENT 'Updater user ID',
  `update_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT 'Update time',
  `status` int DEFAULT 1 COMMENT 'BladeX base status',
  `is_deleted` int NOT NULL DEFAULT 0 COMMENT 'Logical delete flag (0=active, 1=deleted)',
  PRIMARY KEY (`id`) USING BTREE,
  KEY `idx_firewall_rule_tenant_deleted` (`tenant_id`, `is_deleted`) USING BTREE,
  KEY `idx_firewall_rule_tenant_status` (`tenant_id`, `rule_status`, `is_deleted`) USING BTREE,
  KEY `idx_firewall_rule_scope_action` (`tenant_id`, `scope`, `action`, `is_deleted`) USING BTREE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='CRM Firewall Rules';

-- 1b. Firewall Tenant Config (block message & last applied timestamp, blade-system)
CREATE TABLE IF NOT EXISTS `blade_firewall_config` (
  `id` bigint NOT NULL COMMENT 'Primary key (Snowflake ID)',
  `tenant_id` varchar(12) NOT NULL DEFAULT '000000' COMMENT 'Tenant ID',
  `block_message` varchar(500) NOT NULL COMMENT 'Custom block message displayed to denied IPs',
  `last_applied_at` datetime DEFAULT NULL COMMENT 'Timestamp when firewall rules were last applied',
  `create_user` bigint DEFAULT NULL COMMENT 'Creator user ID',
  `create_dept` bigint DEFAULT NULL COMMENT 'Creator dept ID',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Creation time',
  `update_user` bigint DEFAULT NULL COMMENT 'Updater user ID',
  `update_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT 'Update time',
  `status` int DEFAULT 1 COMMENT 'BladeX base status',
  `is_deleted` int NOT NULL DEFAULT 0 COMMENT 'Logical delete flag (0=active, 1=deleted)',
  PRIMARY KEY (`id`) USING BTREE,
  UNIQUE KEY `uk_firewall_config_tenant` (`tenant_id`, `is_deleted`) USING BTREE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='CRM Firewall Tenant Configuration';

-- 2. Manager API Keys (blade-system)
CREATE TABLE IF NOT EXISTS `blade_manager_api_key` (
  `id` bigint NOT NULL COMMENT 'Primary key (Snowflake ID)',
  `tenant_id` varchar(12) NOT NULL DEFAULT '000000' COMMENT 'Tenant ID',
  `name` varchar(256) NOT NULL COMMENT 'API key name',
  `key_type` varchar(32) NOT NULL DEFAULT 'MANAGER' COMMENT 'MANAGER | TRADING',
  `key_status` varchar(32) NOT NULL DEFAULT 'ENABLED' COMMENT 'ENABLED | DISABLED',
  `remark` varchar(256) DEFAULT NULL COMMENT 'Remark',
  `secret_hash` varchar(64) NOT NULL COMMENT 'SHA-256 hex digest of secret (never store plaintext)',
  `masked_key` varchar(64) NOT NULL COMMENT 'Masked key prefix/suffix for display',
  `account_group_scope` varchar(512) NOT NULL DEFAULT '*' COMMENT 'Wildcard expression for account group scope',
  `allow_trade_request` tinyint(1) NOT NULL DEFAULT 0 COMMENT 'Whether trade requests are allowed',
  `restrict_specific_accounts` tinyint(1) NOT NULL DEFAULT 0 COMMENT 'Whether restricted to specific accounts',
  `allowed_account_ids` text DEFAULT NULL COMMENT 'Allowed account IDs expression',
  `excluded_account_ids` text DEFAULT NULL COMMENT 'Excluded account IDs expression',
  `symbol_group_scope` varchar(512) NOT NULL DEFAULT '*' COMMENT 'Wildcard expression for symbol group scope',
  `action_permissions_json` json DEFAULT NULL COMMENT 'Normalized action permissions matrix JSON',
  `ip_whitelist_json` json DEFAULT NULL COMMENT 'Allowed IPv4/CIDR whitelist JSON array',
  `webhook_url` varchar(1024) DEFAULT NULL COMMENT 'Optional callback webhook URL',
  `created_by_name` varchar(64) DEFAULT NULL COMMENT 'Creator display name',
  `create_user` bigint DEFAULT NULL COMMENT 'Creator user ID',
  `create_dept` bigint DEFAULT NULL COMMENT 'Creator dept ID',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Creation time',
  `update_user` bigint DEFAULT NULL COMMENT 'Updater user ID',
  `update_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT 'Update time',
  `status` int DEFAULT 1 COMMENT 'BladeX base status',
  `is_deleted` int NOT NULL DEFAULT 0 COMMENT 'Logical delete flag (0=active, 1=deleted)',
  PRIMARY KEY (`id`) USING BTREE,
  KEY `idx_manager_api_key_tenant_deleted` (`tenant_id`, `is_deleted`) USING BTREE,
  KEY `idx_manager_api_key_tenant_status` (`tenant_id`, `key_status`, `is_deleted`) USING BTREE,
  UNIQUE KEY `uk_manager_api_key_secret_hash` (`secret_hash`) USING BTREE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='CRM Manager API Keys';

-- 3. Brand Settings (blade-system)
CREATE TABLE IF NOT EXISTS `blade_brand_setting` (
  `id` bigint NOT NULL COMMENT 'Primary key (Snowflake ID)',
  `tenant_id` varchar(12) NOT NULL DEFAULT '000000' COMMENT 'Tenant ID',
  `logo_light_url` varchar(1024) DEFAULT '' COMMENT 'Company light logo URL (72x80)',
  `logo_dark_url` varchar(1024) DEFAULT '' COMMENT 'Company dark logo URL (72x80)',
  `login_logo_url` varchar(1024) DEFAULT '' COMMENT 'Login page logo URL (96x96)',
  `system_title` varchar(64) NOT NULL DEFAULT 'VTS CRM Manager' COMMENT 'Backoffice system title',
  `light_theme_json` json NOT NULL COMMENT 'Light mode theme tokens JSON',
  `dark_theme_json` json NOT NULL COMMENT 'Dark mode theme tokens JSON',
  `im_brand_code` varchar(64) DEFAULT 'default' COMMENT 'Optional im-manager brand code',
  `im_ai_enabled` tinyint(1) NOT NULL DEFAULT 0 COMMENT 'Optional im-manager AI toggle',
  `updated_by_name` varchar(64) DEFAULT NULL COMMENT 'Last updater display name',
  `create_user` bigint DEFAULT NULL COMMENT 'Creator user ID',
  `create_dept` bigint DEFAULT NULL COMMENT 'Creator dept ID',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Creation time',
  `update_user` bigint DEFAULT NULL COMMENT 'Updater user ID',
  `update_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT 'Update time',
  `status` int DEFAULT 1 COMMENT 'BladeX base status',
  `is_deleted` int NOT NULL DEFAULT 0 COMMENT 'Logical delete flag (0=active, 1=deleted)',
  PRIMARY KEY (`id`) USING BTREE,
  UNIQUE KEY `uk_brand_setting_tenant` (`tenant_id`, `is_deleted`) USING BTREE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='CRM Tenant Brand Settings';

-- 4. Download Center Export Jobs (blade-resource)
CREATE TABLE IF NOT EXISTS `blade_download_job` (
  `id` bigint NOT NULL COMMENT 'Primary key (Snowflake ID)',
  `tenant_id` varchar(12) NOT NULL DEFAULT '000000' COMMENT 'Tenant ID',
  `file_name` varchar(128) NOT NULL COMMENT 'Formatted filename <ModuleEnglishName>_<MMDDHHmmss>.xlsx',
  `row_count` int NOT NULL COMMENT 'Export row count (1..50000)',
  `module_code` varchar(64) NOT NULL COMMENT 'Export module code',
  `module_name` varchar(64) NOT NULL COMMENT 'Export module display name',
  `module_english_name` varchar(64) NOT NULL COMMENT 'Export module English name',
  `applicant_id` bigint NOT NULL COMMENT 'Owner manager user ID (strict user isolation)',
  `applicant_name` varchar(64) NOT NULL COMMENT 'Owner manager display name',
  `filters_json` json DEFAULT NULL COMMENT 'Captured query filters JSON',
  `visible_columns_json` json DEFAULT NULL COMMENT 'Captured visible columns JSON',
  `job_status` varchar(32) NOT NULL DEFAULT 'PENDING' COMMENT 'PENDING | PROCESSING | COMPLETED | FAILED',
  `failure_reason` varchar(512) DEFAULT NULL COMMENT 'Failure reason when status=FAILED',
  `completed_at` datetime DEFAULT NULL COMMENT 'Completion timestamp',
  `expires_at` datetime NOT NULL COMMENT 'Expiration timestamp (created + 7 days)',
  `create_user` bigint DEFAULT NULL COMMENT 'Creator user ID',
  `create_dept` bigint DEFAULT NULL COMMENT 'Creator dept ID',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Creation time',
  `update_user` bigint DEFAULT NULL COMMENT 'Updater user ID',
  `update_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT 'Update time',
  `status` int DEFAULT 1 COMMENT 'BladeX base status',
  `is_deleted` int NOT NULL DEFAULT 0 COMMENT 'Logical delete flag (0=active, 1=deleted)',
  PRIMARY KEY (`id`) USING BTREE,
  KEY `idx_download_job_owner_time` (`tenant_id`, `applicant_id`, `is_deleted`, `create_time`) USING BTREE,
  KEY `idx_download_job_owner_status` (`tenant_id`, `applicant_id`, `job_status`, `is_deleted`) USING BTREE,
  KEY `idx_download_job_expires` (`expires_at`) USING BTREE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='CRM Download Center Export Jobs';

-- 5. PROP Official Website Config (blade-resource)
CREATE TABLE IF NOT EXISTS `blade_prop_site_config` (
  `id` bigint NOT NULL COMMENT 'Primary key (Snowflake ID)',
  `tenant_id` varchar(12) NOT NULL DEFAULT '000000' COMMENT 'Tenant ID',
  `version` int NOT NULL DEFAULT 0 COMMENT 'Monotonically increasing published version',
  `publish_status` varchar(32) NOT NULL DEFAULT 'DRAFT' COMMENT 'DRAFT | PUBLISHED | MODIFIED',
  `draft_json` longtext NOT NULL COMMENT 'Multi-language 7-section draft JSON document',
  `published_json` longtext DEFAULT NULL COMMENT 'Multi-language 7-section published JSON snapshot',
  `published_at` datetime DEFAULT NULL COMMENT 'Last published timestamp',
  `create_user` bigint DEFAULT NULL COMMENT 'Creator user ID',
  `create_dept` bigint DEFAULT NULL COMMENT 'Creator dept ID',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Creation time',
  `update_user` bigint DEFAULT NULL COMMENT 'Updater user ID',
  `update_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT 'Update time',
  `status` int DEFAULT 1 COMMENT 'BladeX base status',
  `is_deleted` int NOT NULL DEFAULT 0 COMMENT 'Logical delete flag (0=active, 1=deleted)',
  PRIMARY KEY (`id`) USING BTREE,
  UNIQUE KEY `uk_prop_site_config_tenant` (`tenant_id`, `is_deleted`) USING BTREE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='PROP Official Website Multi-Language Configuration';
