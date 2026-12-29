-- Run with the old services stopped. DDL commits independently in MySQL.
-- RENAME refuses to overwrite a conflicting destination.
SET NAMES utf8mb4;
SET @rename = IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema='bladex' AND table_name='vts_website'),
  'RENAME TABLE bladex.vts_website TO bladex.lex_website', 'DO 0');
PREPARE rename_table FROM @rename;
EXECUTE rename_table;
DEALLOCATE PREPARE rename_table;
SET @rename = IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema='bladex' AND table_name='vts_deploy_migrations'),
  'RENAME TABLE bladex.vts_deploy_migrations TO bladex.lex_deploy_migrations', 'DO 0');
PREPARE rename_table FROM @rename;
EXECUTE rename_table;
DEALLOCATE PREPARE rename_table;

ALTER TABLE bladex.lex_website COMMENT='LEX网站内容';
ALTER TABLE bladex.trade_corporate_action_adjustment ALTER COLUMN server_name SET DEFAULT 'LEX';
ALTER TABLE bladex.trade_corporate_action_event ALTER COLUMN server_name SET DEFAULT 'LEX';

START TRANSACTION;
UPDATE bladex.blade_client SET client_id=REPLACE(client_id,'VTSTrader-','LEXTrader-')
 WHERE client_id IN ('VTSTrader-client','VTSTrader-manager','VTSTrader-agent');
UPDATE bladex.blade_dept SET dept_name='LEX Trader 交易平台'
 WHERE id=1123598813738675201 AND dept_name='VTS Trader 交易平台';
UPDATE bladex.blade_email_template SET name=CONCAT('[LEX]',SUBSTRING(name,6))
 WHERE id BETWEEN 1 AND 4 AND UPPER(LEFT(name,5))='[VTS]';
UPDATE bladex.blade_menu SET name='LEX网站内容'
 WHERE id=1942877427503808514 AND name='VTS网站内容';
UPDATE bladex.blade_menu SET path='/api/lex/website/remove'
 WHERE id=1942877427503808517 AND path='/api/vts/website/remove';
UPDATE bladex.blade_message_template SET code='lex-test'
 WHERE id=1 AND code='vts-test';
UPDATE bladex.blade_oss SET endpoint='http://lex-minio:9000'
 WHERE id=1132486733992468482 AND endpoint='http://vts-minio:9000';
UPDATE `xxl-job-v2.4.1`.xxl_job_info SET author='LEX'
 WHERE id BETWEEN 2 AND 17 AND author='VTS';
COMMIT;
