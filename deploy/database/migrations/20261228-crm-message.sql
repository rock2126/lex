-- MySQL 8. Apply after the VTS baseline. No customer, sender, template or permission data is seeded.
CREATE TABLE IF NOT EXISTS `bladex`.`blade_email_channel` (
    `id` bigint NOT NULL,
    `channel_name` varchar(255) NOT NULL,
    `channel_type_code` varchar(128) NOT NULL,
    `config_info` longtext,
    `create_user` bigint DEFAULT NULL,
    `create_dept` bigint DEFAULT NULL,
    `create_time` datetime DEFAULT CURRENT_TIMESTAMP,
    `update_user` bigint DEFAULT NULL,
    `update_time` datetime DEFAULT NULL,
    `status` int NOT NULL DEFAULT 1 COMMENT '1 disabled, 2 enabled',
    `is_deleted` int NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`),
    KEY `idx_email_channel_list` (`is_deleted`, `create_time`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `bladex`.`blade_email_template_language` (
    `id` bigint NOT NULL,
    `template_id` bigint NOT NULL,
    `title` varchar(512) DEFAULT NULL,
    `content` longtext,
    `language` varchar(128) NOT NULL,
    `remark` varchar(1024) DEFAULT NULL,
    `create_user` bigint DEFAULT NULL,
    `create_dept` bigint DEFAULT NULL,
    `create_time` datetime DEFAULT CURRENT_TIMESTAMP,
    `update_user` bigint DEFAULT NULL,
    `update_time` datetime DEFAULT NULL,
    `status` int DEFAULT NULL,
    `is_deleted` int NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`),
    KEY `idx_email_template_language` (`template_id`, `is_deleted`, `language`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SET @crm_message_ddl = IF(
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'bladex'
        AND table_name = 'blade_email_template' AND column_name = 'title'),
    'DO 0',
    'ALTER TABLE `bladex`.`blade_email_template` ADD COLUMN `title` varchar(512) DEFAULT NULL'
);
PREPARE crm_message_stmt FROM @crm_message_ddl;
EXECUTE crm_message_stmt;
DEALLOCATE PREPARE crm_message_stmt;

SET @crm_message_ddl = IF(
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'bladex'
        AND table_name = 'blade_email_template' AND column_name = 'type'),
    'DO 0',
    'ALTER TABLE `bladex`.`blade_email_template` ADD COLUMN `type` int DEFAULT NULL'
);
PREPARE crm_message_stmt FROM @crm_message_ddl;
EXECUTE crm_message_stmt;
DEALLOCATE PREPARE crm_message_stmt;
