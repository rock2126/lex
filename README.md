# LEX 交易平台

LEX 的交易服务负责客户账户、订单、持仓和资金。行情服务连接外部报价源，按交易品种和账户组处理报价。客户成交后，需要对冲的成交量再进入 LP 派单流程。

[架构图与数据流](docs/LEX-Architecture.md) · [部署指南](docs/README.md) · [数据库基线与升级](deploy/database/README.md) · [数据库字段](docs/sql/db/database-ddl.md) · [测试指南](tests/README.md)

![LEX 客户端、Java 服务、行情与对冲链路](docs/LEX-Architecture.png)

## 从哪里开始

| 要做的事 | 入口 |
| --- | --- |
| 开发交易页面和移动端 H5 | [lex-client](lex-client/README.md) |
| 维护 CRM、权限、资金审核和客服工作台 | [lex-crm-manager](lex-crm-manager/README.md) |
| 开发代理工作台 | [lex-agent-client](lex-agent-client/README.md) |
| 开发 Android 和 iOS 原生应用 | [lex-app](lex-app/README.md) · [交易体验评审](docs/mobile-trading-review.md) · [发布验证](docs/flutter-release-validation.md) |
| 接入图表、行情和交易时段 | [lex-tradingview](lex-tradingview/README.md) · [图表接口](docs/LEX-TradingView.md) · [跨端共享模块](packages/) |
| 维护财经日历、新闻和交易信号 | [lex-insights-worker](lex-insights-worker/README.md) |
| 核对交易需求 | [产品规格 V1.0](docs/LEX-交易系统产品需求规格说明书-V1.0.md) · [架构评审页](docs/LEX-Architecture-Review.html) |
| 核对返佣和客服 | [代理业务规格](docs/lex-agent-design.md) · [代理流程图](docs/lex-agent-design.html) · [IM 服务](docs/im-manager-design.md) |
| 接入支付、行情和 LP | [Cregis](docs/cregis-integration.md) · [MT5](trade-quote-adapter/trade-quote-mt5/README.md) · [K 线](docs/kline-upgrade-20261201.md) · [A-Book](docs/LEX-LP-Abook.md) · [oneZero 测试](docs/Onezero-FIX-Test-Guide.md) |
| 配置服务和网关 | [Nacos](docs/nacos/README.md) · [动态路由](docs/nacos/routes/README.md) · [Compose](deploy/docker-compose/) |

产品规格记录目标和验收条件。判断某项能力是否已接入时，先看对应模块的实现、测试和环境配置。浏览 HTML 评审页请在本地打开文件。

## 构建与检查

Java 服务使用 JDK 17、Maven、BladeX 4.7.0.RELEASE 和 Spring Boot 3.5.6。先在仓库根目录检查工具，再构建。

```sh
make check-env
make all
```

[Makefile](Makefile) 先安装 [BladeX 框架](bladex-framework/)，再构建 [根 Maven 工程](pom.xml)。根工程包含 [公共组件](blade-common/)、[平台服务](blade-service/)和[接口](blade-service-api/)、[交易服务](trade-service/)和[接口](trade-service-api/)，以及 [MT5、PrimeXM、oneZero 适配器](trade-quote-adapter/)。Web、Flutter 和 Worker 各自构建，命令见上表。

| 命令 | 用途 |
| --- | --- |
| `make help` | 查看目标列表。首次构建后可按需执行 `make gateway`、`make trade-core` 或 `make im-manager` |
| `make quick` | 本地已有框架依赖时并行重建根工程，跳过测试和 Javadoc |
| `make compile-ordered` | 分模块定位依赖问题 |
| `make test` | 执行根工程 Maven 测试。默认构建会跳过测试 |
| `make test-integration` | 通过 [测试脚本](tests/with-test-services.sh) 启动临时 MySQL 和 Redis，加载测试结构并执行回归 |
| `node --test tests/*.test.mjs` | 用 Node 24 检查共享图表、行情、交易时段和转账预览 |
| `python3 docs/check-docs.py` | 检查本地 Markdown 链接、SVG 背景、服务端口和字段参考中的列名、类型及可空性 |

## 本地访问

按[部署指南](docs/README.md)准备数据库、配置和镜像。开发 Compose 默认在宿主机提供[客户 Web](http://localhost:8080)、[CRM](http://localhost:8090) 和 [TradingView](http://localhost:8900)。浏览器的 `/api/` 由 Web 入口代理到网关。网关在宿主机默认监听 `127.0.0.1:18080`，可通过 `LEX_GATEWAY_PORT` 覆盖。已有部署先查看 [LEX 切换说明](docs/README.md#已有环境切换到-lex)，核对持久化卷和数据库版本。

## Java 服务端口

下表是各模块资源文件声明的开发环境 `server.port`。实际监听还受 Nacos、启动参数和容器映射影响。Maven 模块清单和开发 Compose 启动清单各自独立。

| 平台服务 | 端口 | 职责 |
| --- | ---: | --- |
| `blade-gateway` | 8000 | 网关与路由 |
| `blade-auth` | 8100 | [登录与令牌](blade-service/blade-auth/README.md) |
| `blade-system` | 8106 | 租户、用户、角色、菜单 |
| `blade-resource` | 8010 | 文件和对象存储 |
| `blade-log` | 8103 | 日志 |
| `blade-message` | 8164 | 消息模板、通知和站内信 |
| `blade-email` | 8301 | 邮件 |
| `blade-admin` | 7002 | [服务监控](blade-service/blade-admin/README.md) |
| `blade-swagger` | 18000 | API 文档 |
| `blade-develop` | 7007 | 代码生成 |
| `blade-license` | 19107 | 许可服务 |
| `blade-license-admin` | 19108 | 许可管理 |

| 业务服务 | 端口 | 职责 |
| --- | ---: | --- |
| `trade-core` | 6001 | 账户、交易规则、订单、持仓、资金和对冲登记 |
| `trade-crm` | 6002 | 客户、身份审核和银行卡 |
| `trade-market` | 6003 | 行情订阅、K 线、资讯和 LP 接入 |
| `trade-websocket` | 6004 | 实时推送服务的 HTTP 端口。WebSocket 监听端口另配，开发默认 19109 |
| `trade-listener` | 6005 | 挂单触发、保证金监控和结算 |
| `trade-social` | 6006 | 信号源和跟单 |
| `trade-operation` | 6007 | 运营查询和报表 |
| `trade-payment` | 6008 | 支付渠道、入金、出金和回调 |
| `trade-activity` | 6009 | 活动 |
| `trade-agent` | 1001 | 代理关系、返佣、结算和提现 |
| `im-manager` | 6012 | 访客、客服、知识库和私聊 |

## 许可证与版权声明

LEX 采用 [MIT + NO CLAUDE License (MITNC-1.0)](LICENSE)，标识为 `LicenseRef-MITNC-1.0`。该许可仅适用于 rock2126 有权授权的原创代码和文档。

BladeX、Portexa、wangEditor、TradingView 等第三方组件及行情数据沿用各自的授权条款，详见 [NOTICE](NOTICE)。
