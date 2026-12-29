# LEX 客户 Web 与 H5运行配置

本目录包含开发默认值和公开资源。[GlobalStore](../../src/mobx/global.ts) 请求 `/platform/config.json`。检查部署时同时核对网络响应和[平台素材说明](../../docs/platform-assets/README.md)。

桌面和 H5 分别读取 `CLIENT_ID_PC` 和 `CLIENT_ID_H5`。`REGISTER_MODULE`、`ID_CARD_ONLY`、`KYC_FACE`、`HIDE_ACCOUNT_TRANSFER` 和 `HIDE_CREATE_ACCOUNT` 控制相应入口。 配置文件使用标准 JSON，不能添加注释。发布后检查 `manifest.json`、站点图标、WebSocket 和图片路径。
