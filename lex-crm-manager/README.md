# LEX CRM 管理端

CRM 管理客户、交易账户、订单、行情和支付。客服工作台与消息模板分开授权，详见 [IM 接待流程](../docs/im-manager-design.md)。

## 本地运行

在 `lex-crm-manager/` 下执行。使用 Node.js 24 和 [package.json](package.json) 指定的 pnpm 9.15.5。

```sh
pnpm install
pnpm run dev:lex:dev
```

`dev:lex:dev` 读取 `.env-conf/lex/.env.lex.dev`。使用测试配置时执行 `pnpm run dev:lex:test`。`pnpm run start:mock` 启用项目的模拟接口，未模拟的请求仍需核对目标。`dev:lex:prod` 会加载生产配置，日常调试请用开发环境。

## 修改与验证

- [路由](config/routes.ts) 定义页面，[访问控制](src/access.ts) 处理前端权限。接口调用经[请求封装](src/utils/request.ts)处理。服务端仍需校验租户、操作权限和对象归属。
- 界面颜色使用 [CSS 变量](src/theme/theme.config.ts) 与 [Tailwind 主题](src/theme/theme.tailwind.ts) 中的语义色，检查亮色和暗色模式。
- 改动后运行 `pnpm run tsc` 和 `pnpm run lint`。本地验证构建用 `LEX_SKIP_SENTRY_UPLOAD=1 pnpm run build`，避免上传 source map。正式构建使用 `pnpm run build`。

## 静态部署

将 `dist/` 作为站点根目录。为前端路由设置 `try_files $uri $uri/ /index.html`，API 和 WebSocket 需各自转发。刷新深层路由时检查页面，另查 `/platform/config.json` 的响应类型，避免把回退页当成 JSON。

默认 `build` 最后执行 [clearPlatformFiles](scripts/clearPlatform.js)，清理 `dist/platform`。发布时必须补齐[平台素材和配置](docs/platform-assets/README.md)。

开发 Compose 的 `web-trade-crm-manager` 挂载本项目 `docs/platform-assets/lex/`，并单独挂载运行配置覆盖素材目录中的 `config.json`。 参考[开发 Compose](../deploy/docker-compose/docker-compose_dev.yml)。

## 菜单和权限

![LEX CRM 菜单生成与权限检查](docs/菜单定义说明.png)

以客服工作台为例，先在 [routes.ts](config/routes.ts) 核对 `/:lng/msg/im-desk` 和 `msg:im-desk`。为对应角色授予服务端菜单后，重新获取权限并检查导航。

1. [getMenuData](src/utils/menu.ts) 用服务端菜单匹配可见的本地路由，排除隐藏项、禁用项和空分组。服务端别名优先，缺省时用本地路由名。
2. [groupWorkspaceMenus](src/utils/workspaceMenu.ts) 按业务分组。没有预设分组的页面进入“更多功能”。客服工作台单独排在末尾。图标由 [menuPresentation](src/utils/menuPresentation.ts) 提供。
3. [canAdmin 和 canAction](src/access.ts) 都查询服务端菜单与按钮编码的合集。页面还要求当前登录令牌。隐藏菜单不会撤销访问权限。
