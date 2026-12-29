CREATE TABLE IF NOT EXISTS bladex.blade_user_google_auth (
    id bigint NOT NULL COMMENT '主键',
    tenant_id varchar(64) NOT NULL DEFAULT '000000' COMMENT '租户ID',
    user_id bigint NOT NULL COMMENT '用户ID',
    label varchar(64) NOT NULL COMMENT '验证器备注名',
    secret_key varchar(255) NOT NULL COMMENT '谷歌验证秘钥',
    create_user bigint DEFAULT NULL COMMENT '创建人',
    create_time datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '绑定时间',
    last_used_time datetime DEFAULT NULL COMMENT '最近使用时间',
    is_deleted tinyint NOT NULL DEFAULT 0 COMMENT '是否已删除（0-正常；1-已解绑）',
    PRIMARY KEY (id),
    KEY idx_user_google_auth_user (user_id, is_deleted)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='用户多谷歌验证器绑定表';

INSERT IGNORE INTO bladex.blade_user_google_auth (
    id, tenant_id, user_id, label, secret_key, create_user, create_time, is_deleted
)
SELECT
    u.id,
    COALESCE(NULLIF(u.tenant_id, ''), '000000'),
    u.id,
    '默认验证器',
    TRIM(u.google_secret_key),
    u.id,
    COALESCE(u.update_time, u.create_time, NOW()),
    0
FROM bladex.blade_user u
WHERE u.is_deleted = 0
  AND u.google_status = 1
  AND u.google_secret_key IS NOT NULL
  AND TRIM(u.google_secret_key) <> ''
  AND NOT EXISTS (
      SELECT 1
      FROM bladex.blade_user_google_auth g
      WHERE g.user_id = u.id AND g.is_deleted = 0
  );
