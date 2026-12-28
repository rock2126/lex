-- Apply to the LEX business schema before upgrading trade-crm and trade-core.
-- Keep old requests for audit. Cancelling the rollout must not reopen a closed identity.
CREATE TABLE IF NOT EXISTS bladex.crm_client_closure (
  id bigint NOT NULL,
  tenant_id varchar(64) NOT NULL,
  client_id bigint NOT NULL,
  requested_by bigint NOT NULL,
  requested_at datetime(3) NOT NULL,
  deadline datetime(3) NOT NULL,
  state varchar(12) NOT NULL,
  resolved_by bigint NULL,
  resolved_at datetime(3) NULL,
  active_client bigint GENERATED ALWAYS AS (CASE WHEN state = 'PENDING' THEN client_id ELSE NULL END) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uk_closure_pending (tenant_id, active_client),
  KEY idx_closure_client (tenant_id, client_id, state),
  KEY idx_closure_deadline (tenant_id, state, deadline)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
