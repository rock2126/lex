# LEX 身份认证服务

`blade-auth` 的开发 HTTP 端口为 8100。下表使用服务内路径。经过网关时加 `/blade-auth`，通过 Web 的 `/api/` 代理时再加 `/api`。

| 方法与路径 | 处理入口 |
| --- | --- |
| `GET /oauth/captcha` | 获取验证码 |
| `POST /oauth/token` | 校验客户端并按 `grant_type` 颁发或刷新令牌 |
| `GET /oauth/user-info` | 获取已登录用户信息 |
| `GET /oauth/logout` | 处理退出登录 |

[BladeTokenController](src/main/java/org/springblade/auth/endpoint/BladeTokenController.java) 从 HTTP Basic 头读取客户端身份，用请求参数接收授权信息。当前分支包括 `captcha`、`password`、`social` 和 `refresh_token`。旧版授权码交换示例不适用于此端点。

- 用户名登录使用 `username`、`password` 并按所选流程提供验证码、租户和用户类型。
- 社交登录使用 `source`、`code` 和 `state`。刷新使用 `refresh_token`。
- 验证码、用户信息与退出入口见 [BladeTokenEndPoint](src/main/java/org/springblade/auth/endpoint/BladeTokenEndPoint.java)。测试请求的头部组合见 [pytest 登录夹具](../../tests/conftest.py)。

在根目录执行 `make auth`。集成检查需要隔离的网关、认证服务和 Redis，见[测试指南](../../tests/README.md)。排查时记录请求路径、授权类型和响应码，不记录密码、验证码、认证头或令牌。
