# LEX 代理工作台运行配置

本目录包含开发默认值和公开资源。[GlobalStore](../../src/mobx/global.ts) 请求 `/platform/config.json`。检查部署时同时核对网络响应和[平台素材说明](../../docs/platform-assets/README.md)。

桌面和 H5 分别读取 `CLIENT_ID_PC` 和 `CLIENT_ID_H5`。代理端另有 `REGISTER_APP_CODE`、`FORGOT_PASSWORD_MODULE` 与 `client`。勿直接套用客户站点的配置。 配置文件使用标准 JSON，不能添加注释。发布后检查 `manifest.json`、站点图标、WebSocket 和图片路径。
