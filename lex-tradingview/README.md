# LEX TradingView 独立图表

本项目使用 Next.js 14 和 React 18。独立图表、客户 Web 内置图表和原生应用的资源加载方式见[图表集成说明](../docs/LEX-TradingView.md)。

## 开发与构建

本目录提交了 `package-lock.json`。以下命令在 `lex-tradingview/` 执行。

```sh
npm ci
npm run dev
```

`dev` 加载 `.env.dev`。`dev:lex:prod` 使用生产配置，日常调试请用开发环境。[页面入口](src/pages/index.tsx) 需要 `symbolName` 才展示图表。将示例替换为环境中已经订阅的品种和来源，参数值进行 URL 编码。不要把令牌放入分享链接。

```text
http://localhost:3000/?symbolName=BTCUSDT&quoteSourceCode=mt5&locale=en&theme=dark
```

| 参数 | 用途 |
| --- | --- |
| `symbolName`、`quoteSourceCode` | 交易品种与来源代码。未传账户组时用于构造来源主题 |
| `accountGroupId` | 指定时订阅品种与账户组组合，按字符串传递长 ID |
| `locale` | 默认 `en`，也可传入 `zh_TW` 或 `id_ID` |
| `theme`、`colorType` | 浅色或深色主题。`1` 绿涨红跌，`2` 红涨绿跌 |
| `bgGradientStartColor`、`bgGradientEndColor` | 渐变色十六进制值，省略前导 `#` |
| `chartType`、`showBottomMACD` | 默认蜡烛图。底部 MACD 为 `1` 时显示，`2` 时隐藏 |

[图表组件](src/components/Tradingview/index.tsx) 合并查询参数和 `window.injectParams`。注入值与 URL 应保持一致，尤其要核对 [WebSocket 订阅](src/stores/ws.ts)使用的品种和账户组。

## 验证与静态部署

运行 `npm run lint` 和 `npm run tsc`。`npm run build` 根据 [Next.js 配置](next.config.js) 导出 `dist/`。`npm run build:app` 设置 `APP_MODE=1` 并执行[构建后处理](scripts/buildAfter.sh)，用于相对资源路径的离线包。

独立站点见 [Dockerfile](Dockerfile) 和 [Nginx 配置](nginx.conf)。开发 Compose 默认使用宿主机端口 8900。打开图表后核对历史 K 线、实时更新、切换品种与离开页面后的订阅清理。
