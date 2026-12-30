# LEX 代理工作台

代理端展示邀请、团队、佣金和提现。结算规则和验收场景见[代理业务规格](../docs/lex-agent-design.md)。移动端页面位于 [webapp](src/pages/webapp/README.md)。

## 语言和主题

桌面及手机页面支持简体中文、繁体中文、英文和越南语。首次进入依次读取有效的 URL 语言前缀、设备记录和浏览器语言。切换语言保留邀请参数和当前表单。客服入口与代理页面共用当前语言和主题。

新增文案时同步维护 `src/locales` 下的四套资源。运行 `node --test tests/locales.test.cjs` 检查键名、插值参数、页面静态引用、地区名称和邀请链接。

## 本地运行

在 `lex-agent-client/` 下执行。使用 Node.js 24 和 [package.json](package.json) 指定的 pnpm 9.15.5。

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

默认 `build` 最后执行 [clearPlatformFiles](scripts/clearPlatform.js)，清理 `dist/platform`。发布时必须补齐[平台素材和配置](docs/platform-assets/README.md)。

开发 Compose 中的 `trade-agent` 是 Java 服务。代理 Web 需要单独提供站点、网关代理和平台资源。 参考[开发 Compose](../deploy/docker-compose/docker-compose_dev.yml)。
