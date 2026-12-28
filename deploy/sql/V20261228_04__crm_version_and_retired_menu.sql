SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS app_version_management (
  id BIGINT NOT NULL,
  name VARCHAR(256) NOT NULL,
  platform VARCHAR(128) NOT NULL,
  version_number VARCHAR(64) NOT NULL,
  channel_number VARCHAR(128) NOT NULL,
  device VARCHAR(32) NOT NULL,
  status TINYINT NOT NULL,
  update_content TEXT,
  download_url TEXT,
  blocked_regions TEXT,
  ab_control TINYINT(1) NOT NULL DEFAULT 0,
  remark TEXT,
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  update_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_user VARCHAR(128),
  updated_user VARCHAR(128),
  PRIMARY KEY (id),
  UNIQUE KEY uk_app_release (channel_number, device, version_number),
  KEY idx_app_version_time (create_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

UPDATE blade_menu SET is_deleted = 1
WHERE code = 'prop-config' AND path = '/prop-config' AND is_deleted = 0;
