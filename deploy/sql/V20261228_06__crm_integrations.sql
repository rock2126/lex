CREATE TABLE IF NOT EXISTS blade_integration_setting (
  id BIGINT NOT NULL,
  tenant_id VARCHAR(12) NOT NULL,
  kind VARCHAR(32) NOT NULL,
  name VARCHAR(256) NOT NULL,
  payload JSON NOT NULL,
  revision INT NOT NULL,
  published_payload JSON DEFAULT NULL,
  published_revision INT DEFAULT NULL,
  published_at DATETIME DEFAULT NULL,
  create_user BIGINT NOT NULL,
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  update_user BIGINT NOT NULL,
  update_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  is_deleted TINYINT NOT NULL DEFAULT 0,
  active_name VARCHAR(256) GENERATED ALWAYS AS (IF(is_deleted = 0, name, NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uk_integration_name (tenant_id, kind, active_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
