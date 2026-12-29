# LEX 代理工作台平台素材

[lex/](lex/) 保存 LEX 站点素材。`public/platform/` 是前端工程中的默认资源。部署时以浏览器实际收到的 `/platform/config.json` 为准。[配置加载代码](../../src/mobx/global.ts)会读取同源文件。

开发 Compose 中的 `trade-agent` 是 Java 服务。代理 Web 需要单独提供站点、网关代理和平台资源。

## 发布核对

1. 检查 `name`、`websiteUrl`、`ws` 和 `imgDomain`。HTTPS 站点使用安全的 WebSocket 入口。图片前缀要与反向代理的路径匹配。
2. 分别核对桌面和移动端的 `CLIENT_ID_PC`、`CLIENT_ID_H5` 及对应认证配置。代理端另有 `REGISTER_APP_CODE`、`FORGOT_PASSWORD_MODULE` 与 `client`。勿直接套用客户站点的配置。
3. 检查 [favicon.ico](lex/favicon.ico) 与 [img/](lex/img/) 中的标识。核对 [manifest.json](lex/manifest.json) 中的名称与 [icons/](lex/icons/) 下的实际文件。
4. 在浏览器中确认站点名称、登录、行情连接和图片加载。公开静态文件中的内容对访问者可见。不要在模板或文档中粘贴真实凭据。

[应用构建说明](../../README.md) · [部署指南](../../../docs/README.md)
