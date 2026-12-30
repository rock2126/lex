CREATE TABLE IF NOT EXISTS im_session (
  id CHAR(36) PRIMARY KEY,
  tenant VARCHAR(32) NOT NULL,
  brand VARCHAR(32) NOT NULL DEFAULT 'default',
  kind VARCHAR(12) NOT NULL,
  customer VARCHAR(96) NOT NULL,
  peer VARCHAR(96),
  active_key VARCHAR(196),
  state VARCHAR(16) NOT NULL,
  agent VARCHAR(96),
  language VARCHAR(12) NOT NULL,
  version INT NOT NULL DEFAULT 0,
  seq BIGINT NOT NULL DEFAULT 0,
  reason VARCHAR(64),
  agent_seen_at BIGINT,
  updated_at BIGINT NOT NULL,
  UNIQUE KEY im_active (tenant,brand,active_key),
  KEY im_queue (tenant,brand,state,updated_at),
  KEY im_customer (tenant,customer,updated_at),
  KEY im_peer (tenant,peer,updated_at)
);
CREATE TABLE IF NOT EXISTS im_message (
  session_id CHAR(36) NOT NULL,
  seq BIGINT NOT NULL,
  author VARCHAR(96) NOT NULL,
  kind VARCHAR(16) NOT NULL,
  client_id VARCHAR(64) NOT NULL,
  body TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  PRIMARY KEY (session_id,seq),
  UNIQUE KEY im_retry (session_id,author,client_id)
);
CREATE TABLE IF NOT EXISTS im_reader (
  session_id CHAR(36) NOT NULL,
  actor VARCHAR(96) NOT NULL,
  read_seq BIGINT NOT NULL,
  PRIMARY KEY (session_id,actor)
);
CREATE TABLE IF NOT EXISTS im_guest (
  digest CHAR(64) PRIMARY KEY,
  tenant VARCHAR(32) NOT NULL,
  brand VARCHAR(32) NOT NULL DEFAULT 'default',
  identity_id CHAR(36) NOT NULL,
  expires_at BIGINT NOT NULL,
  KEY im_guest_expiry (expires_at)
);
CREATE TABLE IF NOT EXISTS im_work (
  id CHAR(36) PRIMARY KEY,
  session_id CHAR(36) NOT NULL,
  kind VARCHAR(12) NOT NULL,
  seq BIGINT NOT NULL,
  version INT NOT NULL,
  available_at BIGINT NOT NULL,
  lease CHAR(36),
  UNIQUE KEY im_work_once (session_id,kind,seq),
  KEY im_work_due (kind,available_at)
);
CREATE TABLE IF NOT EXISTS im_faq (
  id CHAR(36) PRIMARY KEY,
  tenant VARCHAR(32) NOT NULL,
  brand VARCHAR(32) NOT NULL DEFAULT 'default',
  language VARCHAR(12) NOT NULL,
  question VARCHAR(255) NOT NULL,
  answer TEXT NOT NULL,
  revision INT NOT NULL DEFAULT 1,
  published BOOLEAN NOT NULL DEFAULT TRUE,
  KEY im_faq_language (tenant,brand,language,published)
);
CREATE TABLE IF NOT EXISTS im_invite (
  digest CHAR(64) PRIMARY KEY,
  tenant VARCHAR(32) NOT NULL,
  brand VARCHAR(32) NOT NULL DEFAULT 'default',
  inviter VARCHAR(96) NOT NULL,
  expires_at BIGINT NOT NULL,
  KEY im_invite_expiry (expires_at)
);
CREATE TABLE IF NOT EXISTS im_block (
  tenant VARCHAR(32) NOT NULL,
  actor VARCHAR(96) NOT NULL,
  peer VARCHAR(96) NOT NULL,
  PRIMARY KEY (tenant,actor,peer)
);
CREATE TABLE IF NOT EXISTS im_quota (
  quota_key VARCHAR(128) NOT NULL,
  minute_id BIGINT NOT NULL,
  hits INT NOT NULL,
  PRIMARY KEY(quota_key,minute_id),
  KEY im_quota_expiry(minute_id)
);

CREATE TABLE IF NOT EXISTS im_brand (
  tenant VARCHAR(32) NOT NULL,
  brand VARCHAR(32) NOT NULL,
  ai_enabled BOOLEAN NOT NULL,
  PRIMARY KEY(tenant,brand)
);
CREATE TABLE IF NOT EXISTS im_queue_agent (
  tenant VARCHAR(32) NOT NULL,
  brand VARCHAR(32) NOT NULL,
  actor VARCHAR(96) NOT NULL,
  PRIMARY KEY(tenant,brand,actor)
);

CREATE TABLE IF NOT EXISTS im_attachment (
  session_id CHAR(36) NOT NULL,
  seq BIGINT NOT NULL,
  filename VARCHAR(255) NOT NULL,
  media_type VARCHAR(64) NOT NULL,
  file_size INT NOT NULL,
  sha256 CHAR(64) NOT NULL,
  content MEDIUMBLOB NOT NULL,
  PRIMARY KEY (session_id,seq),
  FOREIGN KEY (session_id,seq) REFERENCES im_message(session_id,seq) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS im_transcript (
  session_id CHAR(36) NOT NULL,
  seq BIGINT NOT NULL,
  transcript MEDIUMTEXT,
  failure VARCHAR(32),
  lease CHAR(36),
  available_at BIGINT NOT NULL,
  PRIMARY KEY (session_id,seq),
  FOREIGN KEY (session_id,seq) REFERENCES im_attachment(session_id,seq) ON DELETE CASCADE
);

-- Tracks bounded, retryable extraction from closed support transcripts.
CREATE TABLE IF NOT EXISTS im_knowledge_history (
  session_id CHAR(36) PRIMARY KEY,
  after_seq BIGINT NOT NULL
);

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
