# LEX 客户 Web 与 H5

客户可以查看行情、管理交易账户和订单、办理出入金并使用在线客服。移动端页面位于 [webapp](src/pages/webapp/README.md)。

## 本地运行

在 `lex-client/` 下执行。使用 Node.js 24 和 [package.json](package.json) 指定的 pnpm 9.15.5。

```sh
pnpm install
pnpm run dev:lex:dev
```

`dev:lex:dev` 读取 `.env-conf/lex/.env.lex.dev`。使用测试配置时执行 `pnpm run dev:lex:test`。`pnpm run start:mock` 启用项目的模拟接口，未模拟的请求仍需核对目标。`dev:lex:prod` 会加载生产配置，日常调试请用开发环境。

## 修改与验证

- [路由](config/routes.ts) 定义页面，[访问控制](src/access.ts) 处理前端权限。接口调用经[请求封装](src/utils/request.ts)处理。服务端仍需校验租户、操作权限和对象归属。
- 界面颜色使用 [CSS 变量](src/theme/theme.config.ts) 与 [Tailwind 主题](src/theme/theme.tailwind.ts) 中的语义色，检查亮色和暗色模式。
- 改动后运行 `pnpm run tsc` 和 `pnpm run lint`。本地验证构建用 `LEX_SKIP_SENTRY_UPLOAD=1 pnpm run build`，避免上传 source map。正式构建使用 `pnpm run build`。
- `pnpm run build:lex:seo` 使用 LEX 生产环境文件，并设置 `PLATFORM_SEO=1`。需要构建期页面元数据时按站点单独构建，见 [Umi 配置](config/config.ts)。

## 静态部署

将 `dist/` 作为站点根目录。为前端路由设置 `try_files $uri $uri/ /index.html`，API 和 WebSocket 需各自转发。刷新深层路由时检查页面，另查 `/platform/config.json` 的响应类型，避免把回退页当成 JSON。

默认 `build` 运行 `max build`。部署前核对[平台素材和配置](docs/platform-assets/README.md)。

开发 Compose 的 `web-trade-system` 挂载 `platform/config.json` 和 `config.js`，覆盖镜像中的相应文件。 参考[开发 Compose](../deploy/docker-compose/docker-compose_dev.yml)。
