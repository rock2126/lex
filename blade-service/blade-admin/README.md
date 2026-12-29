# LEX 服务监控

`blade-admin` 运行 Spring Boot Admin，开发端口为 7002。业务管理页面见 [LEX CRM](../../lex-crm-manager/README.md)。在仓库根目录运行 `make admin` 构建监控服务。

## 钉钉告警配置

[DingTalkConfiguration](src/main/java/org/springblade/admin/config/DingTalkConfiguration.java) 仅在 `monitor.ding-talk.enabled=true` 时注册告警服务和通知器。字段定义见 [MonitorProperties](src/main/java/org/springblade/admin/dingtalk/MonitorProperties.java)。

| 配置项 | 说明 |
| --- | --- |
| `monitor.ding-talk.enabled` | 默认关闭 |
| `monitor.ding-talk.link` | 通知中使用的监控入口 |
| `monitor.ding-talk.access-token` | 机器人凭据，由受控配置源提供 |
| `monitor.ding-talk.secret` | 启用加签时使用的密钥 |

上线前核对监控入口的访问权限、服务注册和运行环境。检查日志时隐藏机器人地址与签名参数。
