-- ============================================================================
-- LEX CRM & Trade-Service Wave-3 Parity Schema
-- Modules: trade-crm, trade-core, trade-market
-- Tables carry tenant_id, is_deleted, audit columns, and tenant-scoped indexes.
-- ============================================================================

-- 1. WS-18 Feedback (trade-crm)
CREATE TABLE IF NOT EXISTS `trade_feedback` (
    `id`            BIGINT       NOT NULL COMMENT 'Primary key (Snowflake)',
    `tenant_id`     VARCHAR(12)  NOT NULL COMMENT 'Tenant ID',
    `client_id`     BIGINT       NULL COMMENT 'Client ID',
    `client_name`   VARCHAR(128) NULL COMMENT 'Client display name',
    `content`       TEXT         NOT NULL COMMENT 'Feedback content',
    `contact`       VARCHAR(128) NULL COMMENT 'Client contact info',
    `status`        VARCHAR(16)  NOT NULL DEFAULT 'PENDING' COMMENT 'PENDING | REPLIED | ARCHIVED',
    `reply_content` TEXT         NULL COMMENT 'Admin reply content',
    `reply_by`      VARCHAR(64)  NULL COMMENT 'Admin operator name',
    `reply_time`    DATETIME     NULL COMMENT 'Reply timestamp',
    `create_user`   BIGINT       NULL COMMENT 'Creator user ID',
    `create_time`   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Created timestamp',
    `update_user`   BIGINT       NULL COMMENT 'Updater user ID',
    `update_time`   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT 'Updated timestamp',
    `is_deleted`    TINYINT      NOT NULL DEFAULT 0 COMMENT 'Soft delete flag (0=active,1=deleted)',
    PRIMARY KEY (`id`),
    KEY `idx_feedback_tenant_status` (`tenant_id`, `is_deleted`, `status`, `create_time`),
    KEY `idx_feedback_tenant_client` (`tenant_id`, `is_deleted`, `client_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Client feedback records';

-- 2. WS-12 Open Account Meta Settings (trade-core)
CREATE TABLE IF NOT EXISTS `trade_open_account_setting` (
    `id`                             BIGINT      NOT NULL COMMENT 'Primary key',
    `tenant_id`                      VARCHAR(12) NOT NULL COMMENT 'Tenant ID',
    `declarations_json`              LONGTEXT    NULL COMMENT 'MultiLangText[] JSON',
    `agreements_json`                LONGTEXT    NULL COMMENT 'OpenAccountAgreementItem[] JSON',
    `company_urls_json`              LONGTEXT    NULL COMMENT 'CompanyUrlsConfig (10 URLs) JSON',
    `filter_official_server_in_list` TINYINT     NOT NULL DEFAULT 0 COMMENT 'Filter official server flag',
    `updated_by`                     VARCHAR(64) NULL COMMENT 'Last operator name',
    `create_user`                    BIGINT      NULL,
    `create_time`                    DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `update_user`                    BIGINT      NULL,
    `update_time`                    DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    `is_deleted`                     TINYINT     NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`),
    KEY `idx_open_acct_setting_tenant` (`tenant_id`, `is_deleted`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Open account meta settings per tenant';

-- 3. WS-12 Open Account Native Account Types (trade-core)
CREATE TABLE IF NOT EXISTS `trade_open_account_type` (
    `id`                          BIGINT      NOT NULL COMMENT 'Primary key',
    `tenant_id`                   VARCHAR(12) NOT NULL COMMENT 'Tenant ID',
    `environment`                 VARCHAR(16) NOT NULL COMMENT 'DEMO | REAL',
    `islamic`                     TINYINT     NOT NULL DEFAULT 0 COMMENT 'Swap-free / Islamic flag',
    `account_type_names_json`     TEXT        NOT NULL COMMENT 'MultiLangText[] JSON',
    `group_ids_json`              TEXT        NULL COMMENT 'String[] group IDs JSON',
    `group_codes_json`            TEXT        NULL COMMENT 'String[] group codes JSON',
    `default_opening_groups_json` TEXT        NULL COMMENT 'CurrencyDefaultGroup[] JSON',
    `leverages_json`              TEXT        NULL COMMENT 'String[] leverages JSON',
    `default_leverage`            VARCHAR(32) NULL COMMENT 'Default leverage value',
    `initial_funds_json`          TEXT        NULL COMMENT 'InitialFundOption[] JSON',
    `status`                      VARCHAR(16) NOT NULL DEFAULT 'ENABLED' COMMENT 'ENABLED | DISABLED',
    `create_user`                 BIGINT      NULL,
    `create_time`                 DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `update_user`                 BIGINT      NULL,
    `update_time`                 DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    `is_deleted`                  TINYINT     NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`),
    KEY `idx_open_acct_type_tenant_env` (`tenant_id`, `is_deleted`, `environment`, `islamic`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Native Demo/Real account type configs';

-- 4. WS-12 Hot Symbols (trade-core)
CREATE TABLE IF NOT EXISTS `trade_hot_symbol` (
    `id`                BIGINT       NOT NULL COMMENT 'Primary key',
    `tenant_id`         VARCHAR(12)  NOT NULL COMMENT 'Tenant ID',
    `symbol`            VARCHAR(64)  NOT NULL COMMENT 'Symbol code',
    `alias`             VARCHAR(128) NULL COMMENT 'Display alias',
    `symbol_group_name` VARCHAR(128) NULL COMMENT 'Symbol group name',
    `sort_order`        INT          NOT NULL DEFAULT 0 COMMENT 'Display order',
    `create_user`       BIGINT       NULL,
    `create_time`       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `update_user`       BIGINT       NULL,
    `update_time`       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    `is_deleted`        TINYINT      NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`),
    KEY `idx_hot_symbol_tenant_sort` (`tenant_id`, `is_deleted`, `sort_order`),
    KEY `idx_hot_symbol_tenant_sym` (`tenant_id`, `is_deleted`, `symbol`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Ordered hot symbols list';

-- 5. WS-12 Guest Quote Config (trade-core)
CREATE TABLE IF NOT EXISTS `trade_guest_quote_config` (
    `id`                 BIGINT       NOT NULL COMMENT 'Primary key',
    `tenant_id`          VARCHAR(12)  NOT NULL COMMENT 'Tenant ID',
    `account_group_path` VARCHAR(255) NOT NULL DEFAULT 'Real/FREE_QUOTE' COMMENT 'Default guest quote account group path',
    `account_group_id`   VARCHAR(64)  NULL COMMENT 'Account group ID',
    `updated_by`         VARCHAR(64)  NULL,
    `create_user`        BIGINT       NULL,
    `create_time`        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `update_user`        BIGINT       NULL,
    `update_time`        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    `is_deleted`         TINYINT      NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`),
    KEY `idx_guest_quote_tenant` (`tenant_id`, `is_deleted`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Guest default quote group config';

-- 6. WS-14 Floating Leverage Rule Sets (trade-core)
CREATE TABLE IF NOT EXISTS `trade_leverage_rule_set` (
    `id`              BIGINT       NOT NULL COMMENT 'Primary key',
    `tenant_id`       VARCHAR(12)  NOT NULL COMMENT 'Tenant ID',
    `name`            VARCHAR(128) NOT NULL COMMENT 'Rule set name',
    `description`     VARCHAR(512) NULL COMMENT 'Description',
    `assigned_groups` TEXT         NULL COMMENT 'Assigned account group paths',
    `rules_json`      LONGTEXT     NOT NULL COMMENT 'LeverageSymbolRule[] JSON (<=20 tiers per rule)',
    `sort_order`      INT          NOT NULL DEFAULT 0 COMMENT 'Priority order',
    `updated_by`      VARCHAR(64)  NULL,
    `create_user`     BIGINT       NULL,
    `create_time`     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `update_user`     BIGINT       NULL,
    `update_time`     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    `is_deleted`      TINYINT      NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`),
    KEY `idx_leverage_rule_tenant_sort` (`tenant_id`, `is_deleted`, `sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Floating leverage rule sets (max 30 per tenant)';

-- 7. WS-14 Holding Fee Rules (trade-core)
CREATE TABLE IF NOT EXISTS `trade_holding_fee_rule` (
    `id`                       BIGINT       NOT NULL COMMENT 'Primary key',
    `tenant_id`                VARCHAR(12)  NOT NULL COMMENT 'Tenant ID',
    `name`                     VARCHAR(128) NOT NULL COMMENT 'Rule name',
    `status`                   VARCHAR(16)  NOT NULL DEFAULT 'ENABLED' COMMENT 'ENABLED | DISABLED',
    `account_group_expression` VARCHAR(512) NULL COMMENT 'Account group wildcard expression',
    `include_accounts`         TEXT         NULL COMMENT 'Included account IDs',
    `exclude_accounts`         TEXT         NULL COMMENT 'Excluded account IDs',
    `charge_mode`              VARCHAR(32)  NOT NULL COMMENT 'POINTS | BASE_CURRENCY | PROFIT_CURRENCY | MARGIN_CURRENCY | DEPOSIT_CURRENCY',
    `exemption_days`           INT          NOT NULL DEFAULT 0 COMMENT 'Exemption days before charging',
    `charge_frequency_days`    INT          NOT NULL DEFAULT 1 COMMENT 'Charge frequency in days',
    `cumulative`               TINYINT      NOT NULL DEFAULT 0 COMMENT 'Cumulative flag',
    `weekday_coefficients_json` TEXT        NULL COMMENT 'WeekdayCoefficientMap JSON',
    `charge_time`              VARCHAR(16)  NOT NULL DEFAULT '00:00' COMMENT 'HH:mm',
    `server_time_zone`         VARCHAR(64)  NULL DEFAULT 'UTC+0',
    `skip_balance_check`       TINYINT      NOT NULL DEFAULT 0,
    `remark`                   VARCHAR(512) NULL,
    `symbols_json`             LONGTEXT     NULL COMMENT 'HoldingFeeSymbolItem[] JSON',
    `sort_order`               INT          NOT NULL DEFAULT 0,
    `created_by`               VARCHAR(64)  NULL,
    `create_user`              BIGINT       NULL,
    `create_time`              DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `update_user`              BIGINT       NULL,
    `update_time`              DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    `is_deleted`               TINYINT      NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`),
    KEY `idx_holding_fee_tenant_sort` (`tenant_id`, `is_deleted`, `sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Holding fee rules';

-- 8. WS-14 Holding Fee Charge Ledger (trade-core)
CREATE TABLE IF NOT EXISTS `trade_holding_fee_charge` (
    `id`          BIGINT         NOT NULL COMMENT 'Charge ID',
    `tenant_id`   VARCHAR(12)    NOT NULL COMMENT 'Tenant ID',
    `rule_id`     BIGINT         NULL COMMENT 'Holding fee rule ID',
    `order_id`    VARCHAR(64)    NOT NULL COMMENT 'Order ID',
    `charge_date` VARCHAR(32)    NOT NULL COMMENT 'Charge date YYYY-MM-DD',
    `amount`      DECIMAL(20, 8) NOT NULL COMMENT 'Charge amount (negative)',
    `currency`    VARCHAR(16)    NOT NULL DEFAULT 'USD',
    `remark`      VARCHAR(255)   NULL,
    `create_user` BIGINT         NULL,
    `create_time` DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `update_user` BIGINT         NULL,
    `update_time` DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    `is_deleted`  TINYINT        NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`),
    KEY `idx_holding_fee_charge_order` (`tenant_id`, `is_deleted`, `order_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Holding fee charge entries for refund preview';

-- 9. WS-16 Routing Engine Rules (trade-core)
CREATE TABLE IF NOT EXISTS `trade_routing_rule` (
    `id`                  BIGINT       NOT NULL COMMENT 'Primary key',
    `tenant_id`           VARCHAR(12)  NOT NULL COMMENT 'Tenant ID',
    `name`                VARCHAR(128) NOT NULL COMMENT 'Rule name',
    `enabled`             TINYINT      NOT NULL DEFAULT 1,
    `priority`            INT          NOT NULL DEFAULT 1 COMMENT 'Priority rank (1..32)',
    `conditions_json`     LONGTEXT     NULL COMMENT 'RoutingConditionItem[] JSON',
    `action_type`         VARCHAR(32)  NOT NULL COMMENT 'GATEWAY | DEALER | INTERNAL_B_BOOK | REJECT',
    `target_gateway_id`   VARCHAR(64)  NULL,
    `target_gateway_name` VARCHAR(128) NULL,
    `dealer_priority`     INT          NOT NULL DEFAULT 0,
    `delay_ms`            INT          NOT NULL DEFAULT 0,
    `price_mode`          VARCHAR(32)  NOT NULL DEFAULT 'MARKET_PRICE',
    `preprocessing_json`  TEXT         NULL COMMENT 'RoutingPreprocessingConfig JSON',
    `remark`              VARCHAR(512) NULL,
    `create_user`         BIGINT       NULL,
    `create_time`         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `update_user`         BIGINT       NULL,
    `update_time`         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    `is_deleted`          TINYINT      NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`),
    KEY `idx_routing_rule_tenant_prio` (`tenant_id`, `is_deleted`, `priority`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Order routing rules (max 32 per tenant)';

-- 10. WS-16 Routing Engine Execution Logs (trade-core)
CREATE TABLE IF NOT EXISTS `trade_routing_log` (
    `id`                  BIGINT         NOT NULL COMMENT 'Primary key',
    `tenant_id`           VARCHAR(12)    NOT NULL COMMENT 'Tenant ID',
    `rule_id`             VARCHAR(64)    NOT NULL,
    `rule_name`           VARCHAR(128)   NOT NULL,
    `order_id`            VARCHAR(64)    NOT NULL,
    `account_id`          VARCHAR(64)    NOT NULL,
    `symbol`              VARCHAR(64)    NOT NULL,
    `order_type`          VARCHAR(32)    NOT NULL,
    `volume`              DECIMAL(20, 8) NOT NULL DEFAULT 0,
    `matched_action`      VARCHAR(32)    NOT NULL,
    `target_gateway_name` VARCHAR(128)   NULL,
    `dealer_priority`     INT            NULL,
    `delay_ms`            INT            NOT NULL DEFAULT 0,
    `status`              VARCHAR(32)    NOT NULL COMMENT 'ROUTED | FALLBACK | REJECTED',
    `reason`              VARCHAR(512)   NULL,
    `create_user`         BIGINT         NULL,
    `create_time`         DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `update_user`         BIGINT         NULL,
    `update_time`         DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    `is_deleted`          TINYINT        NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`),
    KEY `idx_routing_log_tenant_time` (`tenant_id`, `is_deleted`, `create_time`),
    KEY `idx_routing_log_rule` (`tenant_id`, `is_deleted`, `rule_id`),
    KEY `idx_routing_log_symbol` (`tenant_id`, `is_deleted`, `symbol`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Routing execution logs';

-- 11. WS-16 Automation Engine Rules (trade-core)
CREATE TABLE IF NOT EXISTS `trade_automation_rule` (
    `id`                         BIGINT       NOT NULL COMMENT 'Primary key',
    `tenant_id`                  VARCHAR(12)  NOT NULL COMMENT 'Tenant ID',
    `name`                       VARCHAR(128) NOT NULL COMMENT 'Rule name',
    `enabled`                    TINYINT      NOT NULL DEFAULT 1,
    `phase`                      VARCHAR(32)  NOT NULL DEFAULT 'PHASE_1_ACCOUNT',
    `trigger_event`              VARCHAR(64)  NOT NULL,
    `account_group_wildcard`     VARCHAR(512) NULL,
    `condition_tree_json`        LONGTEXT     NOT NULL COMMENT 'Nested AND/OR AutomationConditionGroup JSON',
    `actions_json`               LONGTEXT     NOT NULL COMMENT 'AutomationAction[] JSON',
    `cooldown_sec`               INT          NOT NULL DEFAULT 0,
    `max_executions_per_account` INT          NULL,
    `remark`                     VARCHAR(512) NULL,
    `create_user`                BIGINT       NULL,
    `create_time`                DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `update_user`                BIGINT       NULL,
    `update_time`                DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    `is_deleted`                 TINYINT      NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`),
    KEY `idx_automation_rule_tenant_event` (`tenant_id`, `is_deleted`, `trigger_event`, `enabled`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Automation engine rules';

-- 12. WS-16 Automation Execution Logs (trade-core)
CREATE TABLE IF NOT EXISTS `trade_automation_execution_log` (
    `id`             BIGINT       NOT NULL COMMENT 'Primary key',
    `tenant_id`      VARCHAR(12)  NOT NULL COMMENT 'Tenant ID',
    `rule_id`        VARCHAR(64)  NOT NULL,
    `rule_name`      VARCHAR(128) NOT NULL,
    `trigger_event`  VARCHAR(64)  NOT NULL,
    `account_id`     VARCHAR(64)  NOT NULL,
    `account_group`  VARCHAR(255) NULL,
    `matched`        TINYINT      NOT NULL DEFAULT 0,
    `action_summary` VARCHAR(512) NULL,
    `status`         VARCHAR(32)  NOT NULL COMMENT 'SUCCESS | PARTIAL_FAILED | FAILED | SKIPPED',
    `error_message`  VARCHAR(512) NULL,
    `duration_ms`    INT          NOT NULL DEFAULT 0,
    `executed_at`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `create_user`    BIGINT       NULL,
    `create_time`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `update_user`    BIGINT       NULL,
    `update_time`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    `is_deleted`     TINYINT      NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`),
    KEY `idx_automation_log_tenant_time` (`tenant_id`, `is_deleted`, `executed_at`),
    KEY `idx_automation_log_rule` (`tenant_id`, `is_deleted`, `rule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Automation execution logs';

-- 13. WS-15 Quote Sync History Tasks (trade-market)
CREATE TABLE IF NOT EXISTS `trade_quote_sync_task` (
    `id`                 BIGINT       NOT NULL COMMENT 'Primary key',
    `tenant_id`          VARCHAR(12)  NOT NULL COMMENT 'Tenant ID',
    `config_id`          VARCHAR(64)  NULL,
    `start_time`         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `end_time`           DATETIME     NULL,
    `status`             VARCHAR(32)  NOT NULL COMMENT 'WAITING | SYNCING | SUCCESS | PARTIAL_SUCCESS | FAILED',
    `server`             VARCHAR(255) NOT NULL,
    `account`            VARCHAR(128) NOT NULL,
    `data_type`          VARCHAR(16)  NOT NULL COMMENT 'M1 | TICKS',
    `mode`               VARCHAR(16)  NOT NULL COMMENT 'REPLACE | MERGE',
    `from_time`          VARCHAR(64)  NULL,
    `to_time`            VARCHAR(64)  NULL,
    `only_quote_session` TINYINT      NOT NULL DEFAULT 0,
    `symbol_summary`     VARCHAR(512) NULL,
    `symbols_json`       LONGTEXT     NULL COMMENT 'QuoteSyncSymbolRow[] JSON',
    `total_symbols`      INT          NOT NULL DEFAULT 0,
    `success_symbols`    INT          NOT NULL DEFAULT 0,
    `failed_symbols`     INT          NOT NULL DEFAULT 0,
    `progress_percent`   INT          NOT NULL DEFAULT 0,
    `operator`           VARCHAR(64)  NULL,
    `error_summary`      VARCHAR(512) NULL,
    `create_user`        BIGINT       NULL,
    `create_time`        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `update_user`        BIGINT       NULL,
    `update_time`        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    `is_deleted`         TINYINT      NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`),
    KEY `idx_quote_sync_tenant_status` (`tenant_id`, `is_deleted`, `status`),
    KEY `idx_quote_sync_tenant_time` (`tenant_id`, `is_deleted`, `start_time`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Quote sync history tasks (concurrency=1 per tenant)';

-- 14. WS-15 Quote Sync Task Logs (trade-market)
CREATE TABLE IF NOT EXISTS `trade_quote_sync_log` (
    `id`          BIGINT       NOT NULL COMMENT 'Primary key',
    `tenant_id`   VARCHAR(12)  NOT NULL COMMENT 'Tenant ID',
    `task_id`     VARCHAR(64)  NOT NULL,
    `log_time`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `level`       VARCHAR(16)  NOT NULL COMMENT 'INFO | WARN | ERROR',
    `tag`         VARCHAR(64)  NOT NULL,
    `message`     VARCHAR(1024) NOT NULL,
    `is_anomaly`  TINYINT      NOT NULL DEFAULT 0,
    `create_user` BIGINT       NULL,
    `create_time` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `update_user` BIGINT       NULL,
    `update_time` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    `is_deleted`  TINYINT      NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`),
    KEY `idx_quote_sync_log_task` (`tenant_id`, `is_deleted`, `task_id`, `log_time`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Quote sync execution logs';

-- 15. WS-15 Price Statistics (trade-market)
CREATE TABLE IF NOT EXISTS `trade_price_stats` (
    `id`                       BIGINT         NOT NULL COMMENT 'Primary key',
    `tenant_id`                VARCHAR(12)    NOT NULL COMMENT 'Tenant ID',
    `symbol`                   VARCHAR(64)    NOT NULL,
    `symbol_group`             VARCHAR(128)   NULL,
    `asset_class`              VARCHAR(32)    NULL COMMENT 'FOREX | CFD | FUTURES | STOCK | CRYPTO',
    `digits`                   INT            NOT NULL DEFAULT 5,
    `adjustment_basis`         VARCHAR(16)    NOT NULL DEFAULT 'UNADJUSTED' COMMENT 'FORWARD | BACKWARD | UNADJUSTED',
    `today_open`               DECIMAL(24, 8) NOT NULL DEFAULT 0,
    `prev_close`               DECIMAL(24, 8) NOT NULL DEFAULT 0,
    `last_price`               DECIMAL(24, 8) NOT NULL DEFAULT 0,
    `today_high`               DECIMAL(24, 8) NOT NULL DEFAULT 0,
    `today_low`                DECIMAL(24, 8) NOT NULL DEFAULT 0,
    `today_volume`             DECIMAL(24, 8) NOT NULL DEFAULT 0,
    `today_ticks`              BIGINT         NOT NULL DEFAULT 0,
    `today_change`             DECIMAL(24, 8) NOT NULL DEFAULT 0,
    `today_change_pct`         DECIMAL(16, 4) NOT NULL DEFAULT 0,
    `today_amplitude_pct`      DECIMAL(16, 4) NOT NULL DEFAULT 0,
    `prev_settlement`          DECIMAL(24, 8) NULL,
    `high_52w`                 DECIMAL(24, 8) NOT NULL DEFAULT 0,
    `low_52w`                  DECIMAL(24, 8) NOT NULL DEFAULT 0,
    `all_time_high`            DECIMAL(24, 8) NOT NULL DEFAULT 0,
    `all_time_low`             DECIMAL(24, 8) NOT NULL DEFAULT 0,
    `return_5d`                DECIMAL(16, 4) NOT NULL DEFAULT 0,
    `return_1m`                DECIMAL(16, 4) NOT NULL DEFAULT 0,
    `return_6m`                DECIMAL(16, 4) NOT NULL DEFAULT 0,
    `return_1y`                DECIMAL(16, 4) NOT NULL DEFAULT 0,
    `return_5y`                DECIMAL(16, 4) NOT NULL DEFAULT 0,
    `return_since_listing`     DECIMAL(16, 4) NOT NULL DEFAULT 0,
    `return_ytd`               DECIMAL(16, 4) NOT NULL DEFAULT 0,
    `max_drawdown_pct`         DECIMAL(16, 4) NOT NULL DEFAULT 0,
    `max_drawdown_peak_date`   VARCHAR(32)    NULL,
    `max_drawdown_trough_date` VARCHAR(32)    NULL,
    `create_user`              BIGINT         NULL,
    `create_time`              DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `update_user`              BIGINT         NULL,
    `update_time`              DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    `is_deleted`               TINYINT        NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`),
    KEY `idx_price_stats_tenant_sym` (`tenant_id`, `is_deleted`, `symbol`, `adjustment_basis`),
    KEY `idx_price_stats_tenant_class` (`tenant_id`, `is_deleted`, `asset_class`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Symbol price statistics (52W/ATH/returns/drawdown)';

-- 16. WS-16 LP Gateway Manager (trade-market)
CREATE TABLE IF NOT EXISTS `trade_lp_gateway` (
    `id`                           BIGINT       NOT NULL COMMENT 'Primary key',
    `tenant_id`                    VARCHAR(12)  NOT NULL COMMENT 'Tenant ID',
    `name`                         VARCHAR(128) NOT NULL,
    `code`                         VARCHAR(64)  NOT NULL,
    `gateway_type`                 VARCHAR(32)  NOT NULL COMMENT 'TRADE | QUOTE | TRADE_QUOTE | SPLIT | DIVIDEND | SWAP',
    `provider_type`                VARCHAR(32)  NOT NULL COMMENT 'ONEZERO | LMAX | LEX | PRIME_XM | FIX_44 | CUSTOM',
    `enabled`                      TINYINT      NOT NULL DEFAULT 1,
    `priority`                     INT          NOT NULL DEFAULT 1,
    `connection_status`            VARCHAR(32)  NOT NULL DEFAULT 'DISCONNECTED',
    `trade_context_busy`           TINYINT      NOT NULL DEFAULT 0,
    `reconnect_latency_ms`         INT          NULL,
    `quote_latency_ms`             INT          NULL,
    `last_connected_at`            DATETIME     NULL,
    `last_disconnected_at`         DATETIME     NULL,
    `order_types_json`             VARCHAR(255) NULL,
    `account_group_wildcard`       VARCHAR(512) NULL,
    `symbol_wildcard`              VARCHAR(512) NULL,
    `fix_params_json`              LONGTEXT     NULL,
    `symbol_mappings_json`         LONGTEXT     NULL,
    `reconnect_config_json`        TEXT         NULL,
    `auto_sync_config_json`        TEXT         NULL,
    `update_symbol_info_json`      TEXT         NULL,
    `remark`                       VARCHAR(512) NULL,
    `create_user`                  BIGINT       NULL,
    `create_time`                  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `update_user`                  BIGINT       NULL,
    `update_time`                  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    `is_deleted`                   TINYINT      NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`),
    KEY `idx_lp_gateway_tenant_prio` (`tenant_id`, `is_deleted`, `priority`),
    KEY `idx_lp_gateway_tenant_code` (`tenant_id`, `is_deleted`, `code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='LP Gateway configurations';

CREATE TABLE IF NOT EXISTS `trade_lp_gateway_symbol_task` (
    `id`                 BIGINT       NOT NULL COMMENT 'Task ID',
    `tenant_id`          VARCHAR(12)  NOT NULL COMMENT 'Tenant ID',
    `gateway_id`         VARCHAR(64)  NOT NULL,
    `gateway_name`       VARCHAR(128) NOT NULL,
    `status`             VARCHAR(32)  NOT NULL COMMENT 'PENDING | RUNNING | COMPLETED | STOPPED | FAILED',
    `progress_percent`   INT          NOT NULL DEFAULT 0,
    `total_count`        INT          NOT NULL DEFAULT 0,
    `imported_new_count` INT          NOT NULL DEFAULT 0,
    `updated_count`      INT          NOT NULL DEFAULT 0,
    `failed_count`       INT          NOT NULL DEFAULT 0,
    `message`            VARCHAR(512) NULL,
    `create_user`        BIGINT       NULL,
    `create_time`        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `update_user`        BIGINT       NULL,
    `update_time`        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    `is_deleted`         TINYINT      NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`),
    KEY `idx_lp_gw_sym_task` (`tenant_id`, `is_deleted`, `gateway_id`, `id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='LP Gateway symbol sync/import tasks';

CREATE TABLE IF NOT EXISTS `trade_lp_gateway_position` (
    `id`            BIGINT         NOT NULL COMMENT 'Primary key',
    `tenant_id`     VARCHAR(12)    NOT NULL COMMENT 'Tenant ID',
    `gateway_code`  VARCHAR(64)    NOT NULL,
    `gateway_name`  VARCHAR(128)   NOT NULL,
    `symbol`        VARCHAR(64)    NOT NULL,
    `side`          VARCHAR(16)    NOT NULL COMMENT 'BUY | SELL',
    `order_type`    VARCHAR(32)    NOT NULL,
    `status`        VARCHAR(16)    NOT NULL COMMENT 'FILLED | UNFILLED',
    `lots`          DECIMAL(20, 8) NOT NULL DEFAULT 0,
    `price`         DECIMAL(24, 8) NOT NULL DEFAULT 0,
    `digits`        INT            NOT NULL DEFAULT 5,
    `calc_mode`     VARCHAR(32)    NOT NULL DEFAULT 'FOREX',
    `contract_size` DECIMAL(24, 8) NOT NULL DEFAULT 100000,
    `tick_price`    DECIMAL(24, 8) NULL,
    `tick_size`     DECIMAL(24, 8) NULL,
    `usd_rate`      DECIMAL(24, 8) NOT NULL DEFAULT 1,
    `trade_time`    DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `create_user`   BIGINT         NULL,
    `create_time`   DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `update_user`   BIGINT         NULL,
    `update_time`   DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    `is_deleted`    TINYINT        NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`),
    KEY `idx_lp_gw_pos_tenant` (`tenant_id`, `is_deleted`, `gateway_code`, `symbol`, `trade_time`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='LP Gateway position orders';

CREATE TABLE IF NOT EXISTS `trade_lp_gateway_history` (
    `id`               BIGINT         NOT NULL COMMENT 'Primary key',
    `tenant_id`        VARCHAR(12)    NOT NULL COMMENT 'Tenant ID',
    `gateway_id`       VARCHAR(64)    NOT NULL,
    `gateway_name`     VARCHAR(128)   NOT NULL,
    `request_time`     DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `account_id`       VARCHAR(64)    NOT NULL,
    `order_id`         VARCHAR(64)    NOT NULL,
    `status`           VARCHAR(64)    NOT NULL,
    `symbol`           VARCHAR(64)    NOT NULL,
    `exec_type`        VARCHAR(32)    NOT NULL,
    `order_type`       VARCHAR(32)    NOT NULL,
    `volume`           DECIMAL(20, 8) NOT NULL DEFAULT 0,
    `customer_price`   DECIMAL(24, 8) NOT NULL DEFAULT 0,
    `broker_price`     DECIMAL(24, 8) NOT NULL DEFAULT 0,
    `fill_mode`        VARCHAR(16)    NOT NULL DEFAULT 'Market',
    `execution_policy` VARCHAR(16)    NOT NULL DEFAULT 'IOC',
    `expire_time`      DATETIME       NULL,
    `trade_reason`     VARCHAR(64)    NULL,
    `comment`          VARCHAR(255)   NULL,
    `broker_order_id`  VARCHAR(64)    NULL,
    `broker_deal_id`   VARCHAR(64)    NULL,
    `filled_volume`    DECIMAL(20, 8) NOT NULL DEFAULT 0,
    `canceled_volume`  DECIMAL(20, 8) NOT NULL DEFAULT 0,
    `avg_fill_price`   DECIMAL(24, 8) NOT NULL DEFAULT 0,
    `execution_time`   DATETIME       NULL,
    `cancel_time`      DATETIME       NULL,
    `latency_ms`       INT            NULL,
    `create_user`      BIGINT         NULL,
    `create_time`      DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `update_user`      BIGINT         NULL,
    `update_time`      DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    `is_deleted`       TINYINT        NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`),
    KEY `idx_lp_gw_hist_tenant_time` (`tenant_id`, `is_deleted`, `request_time`),
    KEY `idx_lp_gw_hist_gw` (`tenant_id`, `is_deleted`, `gateway_id`, `symbol`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='LP Gateway execution history';

CREATE TABLE IF NOT EXISTS `trade_lp_gateway_alert_config` (
    `id`                       BIGINT         NOT NULL COMMENT 'Primary key',
    `tenant_id`                VARCHAR(12)    NOT NULL COMMENT 'Tenant ID',
    `monitor_timeout`          TINYINT        NOT NULL DEFAULT 1,
    `monitor_reject_rate`      TINYINT        NOT NULL DEFAULT 1,
    `window_type`              VARCHAR(16)    NOT NULL DEFAULT 'MINUTES',
    `window_size`              INT            NOT NULL DEFAULT 5,
    `min_success_rate_percent` DECIMAL(10, 4) NOT NULL DEFAULT 95.0000,
    `create_user`              BIGINT         NULL,
    `create_time`              DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `update_user`              BIGINT         NULL,
    `update_time`              DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    `is_deleted`               TINYINT        NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`),
    KEY `idx_lp_gw_alert_tenant` (`tenant_id`, `is_deleted`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='LP Gateway alert rule config';

CREATE TABLE IF NOT EXISTS `trade_lp_gateway_log` (
    `id`           BIGINT        NOT NULL COMMENT 'Primary key',
    `tenant_id`    VARCHAR(12)   NOT NULL COMMENT 'Tenant ID',
    `gateway_id`   VARCHAR(64)   NOT NULL,
    `gateway_name` VARCHAR(128)  NOT NULL,
    `level`        VARCHAR(16)   NOT NULL COMMENT 'INFO | WARN | ERROR',
    `event_type`   VARCHAR(64)   NOT NULL,
    `message`      VARCHAR(1024) NOT NULL,
    `latency_ms`   INT           NULL,
    `create_user`  BIGINT        NULL,
    `create_time`  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `update_user`  BIGINT        NULL,
    `update_time`  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    `is_deleted`   TINYINT       NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`),
    KEY `idx_lp_gw_log_tenant_time` (`tenant_id`, `is_deleted`, `create_time`),
    KEY `idx_lp_gw_log_gw` (`tenant_id`, `is_deleted`, `gateway_id`, `level`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='LP Gateway event logs';
