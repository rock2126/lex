# LEX CRM 管理端平台素材

[lex/](lex/) 保存 LEX 站点素材。`public/platform/` 是前端工程中的默认资源。部署时以浏览器实际收到的 `/platform/config.json` 为准。[配置加载代码](../../src/mobx/global.ts)会读取同源文件。

开发 Compose 的 `web-trade-crm-manager` 挂载本项目 `docs/platform-assets/lex/`，并单独挂载运行配置覆盖素材目录中的 `config.json`。

## 发布核对

1. 检查 `name`、`websiteUrl`、`ws` 和 `imgDomain`。HTTPS 站点使用安全的 WebSocket 入口。图片前缀要与反向代理的路径匹配。
2. 配置 `CLIENT_ID` 对应的 CRM 客户端。生成客户组开户链接时核对 `CLIENT_WEB_URL` 是否指向客户站点。
3. 检查 [favicon.ico](lex/favicon.ico) 与 [img/](lex/img/) 中的标识。分别验收侧栏展开和折叠时的图标。
4. 在浏览器中确认站点名称、登录、行情连接和图片加载。公开静态文件中的内容对访问者可见。不要在模板或文档中粘贴真实凭据。

[应用构建说明](../../README.md) · [部署指南](../../../docs/README.md)
