USE bladex;

CREATE TABLE IF NOT EXISTS im_session_metadata (
  session_id CHAR(36) PRIMARY KEY,
  team VARCHAR(32) NOT NULL DEFAULT '',
  priority VARCHAR(8) NOT NULL DEFAULT 'normal',
  resolution VARCHAR(128) NOT NULL DEFAULT '',
  labels VARCHAR(512) NOT NULL DEFAULT '',
  snoozed_until BIGINT NOT NULL DEFAULT 0,
  FOREIGN KEY (session_id) REFERENCES im_session(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS im_note (
  id CHAR(36) PRIMARY KEY,
  session_id CHAR(36) NOT NULL,
  author VARCHAR(96) NOT NULL,
  client_id VARCHAR(64) NOT NULL,
  body TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  UNIQUE KEY im_note_retry (session_id,author,client_id),
  KEY im_note_history (session_id,created_at,id),
  FOREIGN KEY (session_id) REFERENCES im_session(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS im_rating (
  session_id CHAR(36) PRIMARY KEY,
  score TINYINT NOT NULL,
  solved VARCHAR(4) NOT NULL,
  feedback TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  FOREIGN KEY (session_id) REFERENCES im_session(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS im_support_policy (
  tenant VARCHAR(32) NOT NULL,
  brand VARCHAR(32) NOT NULL,
  title VARCHAR(80) NOT NULL,
  greeting VARCHAR(500) NOT NULL,
  hours VARCHAR(120) NOT NULL,
  auto_assign BOOLEAN NOT NULL,
  csat BOOLEAN NOT NULL,
  sla_minutes INT NOT NULL,
  PRIMARY KEY (tenant,brand)
);

CREATE TABLE IF NOT EXISTS im_staff (
  tenant VARCHAR(32) NOT NULL,
  brand VARCHAR(32) NOT NULL,
  actor VARCHAR(96) NOT NULL,
  capacity INT NOT NULL,
  team VARCHAR(32) NOT NULL,
  PRIMARY KEY (tenant,brand,actor)
);

CREATE TABLE IF NOT EXISTS im_staff_alias (
  tenant VARCHAR(32) NOT NULL,
  brand VARCHAR(32) NOT NULL,
  actor VARCHAR(96) NOT NULL,
  public_name VARCHAR(32) NOT NULL DEFAULT '',
  PRIMARY KEY (tenant,brand,actor)
);

CREATE TABLE IF NOT EXISTS im_presence (
  tenant VARCHAR(32) NOT NULL,
  actor VARCHAR(96) NOT NULL,
  status VARCHAR(8) NOT NULL,
  seen_at BIGINT NOT NULL,
  PRIMARY KEY (tenant,actor)
);

CREATE TABLE IF NOT EXISTS im_mention (
  session_id CHAR(36) NOT NULL,
  actor VARCHAR(96) NOT NULL,
  PRIMARY KEY (session_id,actor),
  FOREIGN KEY (session_id) REFERENCES im_session(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS im_audit (
  id CHAR(36) PRIMARY KEY,
  tenant VARCHAR(32) NOT NULL,
  brand VARCHAR(32) NOT NULL,
  actor VARCHAR(96) NOT NULL,
  action VARCHAR(32) NOT NULL,
  target VARCHAR(96) NOT NULL,
  created_at BIGINT NOT NULL,
  KEY im_audit_time (tenant,created_at,id)
);

CREATE TABLE IF NOT EXISTS im_session_deposit (
  session_id CHAR(36) NOT NULL,
  seq BIGINT NOT NULL,
  deposit_id BIGINT NOT NULL,
  PRIMARY KEY (session_id,seq),
  KEY im_deposit_order (deposit_id),
  FOREIGN KEY (session_id,seq) REFERENCES im_message(session_id,seq) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS im_session_origin (
  session_id CHAR(36) PRIMARY KEY,
  tenant VARCHAR(32) NOT NULL,
  brand VARCHAR(32) NOT NULL,
  ip VARCHAR(45) NOT NULL,
  region VARCHAR(160) NOT NULL,
  device VARCHAR(20) NOT NULL,
  browser VARCHAR(20) NOT NULL,
  os VARCHAR(20) NOT NULL,
  zone VARCHAR(64) NOT NULL,
  screen VARCHAR(12) NOT NULL,
  language VARCHAR(24) NOT NULL,
  device_key VARCHAR(16) NOT NULL,
  fingerprint VARCHAR(12) NOT NULL,
  agent_name VARCHAR(128) NOT NULL,
  seen_at BIGINT NOT NULL,
  KEY im_origin_device (tenant,brand,device_key),
  KEY im_origin_expiry (seen_at),
  FOREIGN KEY (session_id) REFERENCES im_session(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS im_resolution_archive (
  session_id CHAR(36) NOT NULL,
  closed_version INT NOT NULL,
  agent VARCHAR(96),
  resolution VARCHAR(128) NOT NULL,
  closed_at BIGINT NOT NULL,
  score TINYINT,
  solved VARCHAR(4),
  feedback TEXT,
  rated_at BIGINT,
  PRIMARY KEY(session_id,closed_version),
  FOREIGN KEY(session_id) REFERENCES im_session(id) ON DELETE CASCADE
);
