# LEX 客户 Web 与 H5移动端 H5

本目录使用 React。原生 iOS 和 Android 代码见 [lex-app](../../../../lex-app/README.md)。

- 移植布局时使用 [Base](components/Base/) 的 `View`、`Text` 和本地组件。检查 `className` 与内联 `style` 的类型。
- 纵向容器显式设置 `flex flex-col`。复用[主题变量](../../theme/theme.config.ts)，检查窄屏、深色主题和长文本。
- 路由由 [routes.ts](../../../config/routes.ts) 定义。网络请求复用 [request.ts](../../utils/request.ts)。切换账户和离开页面时检查订阅清理。
