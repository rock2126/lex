SET @role_remark_ddl = IF(
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'bladex'
        AND table_name = 'blade_role' AND column_name = 'remark'),
    'DO 0',
    'ALTER TABLE `bladex`.`blade_role` ADD COLUMN `remark` varchar(255) DEFAULT NULL COMMENT ''角色说明'''
);
PREPARE role_remark_stmt FROM @role_remark_ddl;
EXECUTE role_remark_stmt;
DEALLOCATE PREPARE role_remark_stmt;
