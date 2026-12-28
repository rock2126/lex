-- LEX MySQL 8, after the v14 baseline and before deploying the CRM profile endpoints.
-- One-time additive migration. Older clients ignore these columns on application rollback.
ALTER TABLE bladex.crm_client
    ADD COLUMN tags JSON NULL COMMENT 'Manual CRM labels',
    ADD COLUMN registration_source VARCHAR(24) NOT NULL DEFAULT 'Other',
    ADD COLUMN client_type VARCHAR(16) NOT NULL DEFAULT 'PERSONAL',
    ADD COLUMN preferred_contact VARCHAR(16) NULL,
    ADD COLUMN wechat VARCHAR(64) NULL;
