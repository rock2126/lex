# LEX 交易系统架构

[开发端口和工程入口](../README.md) · [架构评审页](LEX-Architecture-Review.html) · [部署与配置](README.md)

![LEX 服务分层与关键数据流](LEX-Architecture.png)

[架构图排版源文件](diagrams/architecture.html)按 1,240 像素宽排版，以两倍分辨率导出 PNG。

## 终端和接入

| 入口 | 代码边界 |
| --- | --- |
| 客户 Web、H5、CRM 和代理端 | [lex-client](../lex-client/)、[lex-crm-manager](../lex-crm-manager/) 和 [lex-agent-client](../lex-agent-client/) 分别维护路由和权限。开发环境的 Web 反向代理把 `/api/` 请求转给 `blade-gateway` |
| 原生应用和图表 | [lex-app](../lex-app/) 使用 Flutter。[lex-tradingview](../lex-tradingview/) 提供独立图表页，图表与交易时段逻辑见 [packages](../packages/) |
| 身份与服务发现 | [blade-auth](../blade-service/blade-auth/README.md) 签发令牌。网关依据[动态路由](nacos/routes/README.md)定位服务。业务服务按身份、租户和对象归属继续校验 |
| 资讯 | [lex-insights-worker](../lex-insights-worker/) 提供日历、新闻和信号。它与交易报价源分开配置 |
| 在线客服 | [im-manager](im-manager-design.md) 处理访客、登录会话、坐席与知识库。站内信和业务通知由 `blade-message` 负责 |

## 客户成交与外部对冲

交易请求进入 `trade-core`，校验账户、品种、交易时段、报价与保证金。挂单还要经过触发判断。内部成交与 LP 回报有不同的标识和完成时间，排查时需分别核对。

![客户成交、挂单触发与外部对冲](diagrams/orders.svg)

<details>
<summary>查看 Mermaid 流程定义</summary>

```mermaid
flowchart LR
    subgraph Execution["客户订单"]
        direction TB
        UI[交易终端] --> GW[blade-gateway] --> CORE[trade-core 校验订单]
        CORE --> P{等待触发？}
        P -->|是| WAIT[挂单]
        WAIT --> WATCH[trade-listener 监控触发条件]
        WATCH --> CHECK[复核交易条件]
        CHECK --> FILL[记录客户成交与持仓]
        P -->|否且校验通过| FILL
    end
    subgraph Hedge["外部对冲"]
        direction TB
        LEG[trade_hedge_leg] --> DISPATCH[HedgeDispatchService]
        DISPATCH --> MARKET[trade-market] --> LP[oneZero 或 PrimeXM]
        LP --> REPORT[持久化并投递回报]
        REPORT --> LEDGER[trade-core 更新对冲量与订单摘要]
    end
    Execution --> LOT[同一事务登记成交与开仓批次或平仓分配]
    LOT -->|有待对冲量| Hedge
```

</details>

[TradeServiceImpl](../trade-service/trade-core/src/main/java/org/trade/core/serviceUtils/impl/TradeServiceImpl.java) 调用 [HedgeFillLedger](../trade-service/trade-core/src/main/java/org/trade/core/service/HedgeFillLedger.java)。B-Book 开仓批次不外发。A-Book 开仓批次保留原始来源，平仓分配受已确认的 LP 开仓量约束。详见 [LP 对冲](LEX-LP-Abook.md)。

## 报价、K 线与推送

![报价、K 线与实时推送](diagrams/quotes.svg)

<details>
<summary>查看 Mermaid 流程定义</summary>

```mermaid
flowchart TD
    S[MT5 / PrimeXM / oneZero] --> A[trade-quote-adapter]
    A --> M[trade-market 映射品种与账户组并计算点差]
    M --> R[(Redis 价格与深度快照)]
    R --> C[trade-core 交易校验]
    M --> Q[MarketQuotePublisher]
    Q -->|MQTT 价格与深度| WS[trade-websocket]
    WS -->|按订阅推送| T[客户终端]
    M --> K[K 线与历史行情]
    K -->|历史查询| T
```

</details>

[MarketQuotePublisher](../trade-service/trade-market/src/main/java/org/trade/market/mq/MarketQuotePublisher.java) 通过 MQTT 发布价格和深度。[WebSocket 服务](../trade-service/trade-websocket/) 接收后分发。检查某个品种时，同时比对来源别名、账户组、交易时段、报价时间和订阅主题。Redis 有快照只能说明曾写入数据。历史区间与实时更新的衔接见 [TradingView](LEX-TradingView.md) 和 [K 线日历](kline-upgrade-20261201.md)。

## 支付和余额

![支付回调与账户余额](diagrams/funds.svg)

<details>
<summary>查看 Mermaid 流程定义</summary>

```mermaid
flowchart TD
    T[客户] --> P[trade-payment]
    P -->|入金申请| D[订单与收款地址]
    P -->|出金申请| W[扣款确认与审核]
    W -->|通过| U[提币请求]
    D --> N[通道通知]
    U --> N
    N --> V[校验来源与签名]
    V --> I[回调收件箱]
    I --> B[匹配订单与幂等处理]
    B --> C[trade-core 账户与流水]
```

</details>

上图以 [Cregis](cregis-integration.md) 为例。提币受理后要等待终态，成功后不得重复扣款。对回调重复、延迟或未匹配订单的情况，先核对通道流水、收件箱和账户入账记录。银行凭证审核按对应渠道流程处理。

## 跟单与代理返佣

![跟单与代理结算时序](diagrams/copy.svg)

<details>
<summary>查看 Mermaid 流程定义</summary>

```mermaid
sequenceDiagram
    participant C as trade-core
    participant Q as RabbitMQ
    participant S as trade-social
    participant A as trade-agent
    C->>Q: 发布跟单相关成交事件
    Q->>S: FOLLOW_TRADE_RECORDS_QUEUE
    S->>S: 核对跟随关系和成交记录
    opt 满足跟单条件
        S->>C: 提交跟随订单
        C-->>S: 返回订单处理结果
    end
    Note over A: 独立调度
    A->>A: 处理订单并生成佣金明细
    A->>A: 即时或周期结算
```

</details>

[TradeRecordsQueueHandler](../trade-service/trade-social/src/main/java/org/trade/social/handler/TradeRecordsQueueHandler.java) 消费成交事件并调用交易接口。真实账户平仓记录由数据库触发器 `after_trade_records_insert` 写入 `agent_trade_records`。代理佣金由 [RebateJobService](../trade-service/trade-agent/src/main/java/org/trade/agent/job/RebateJobService.java) 单独处理。[代理产品规格](lex-agent-design.md)列出规则和验收场景。

## 运行边界

- [开发 Compose](../deploy/docker-compose/docker-compose_dev.yml) 定义本地服务、网络、挂载和宿主机映射。Nacos 提供服务发现与配置，XXL-Job 执行已配置的调度任务。部分内部任务由 Spring 定时执行，例如对冲派单。
- MySQL 保存交易、支付、IM 和对冲记录。Redis 保存快照、缓存和锁。MinIO 用于对象存储。初始化与已有库升级见[数据库指南](../deploy/database/README.md)。
- RabbitMQ 承载跟单、活动和通知等异步事件。MQTT 承载实时行情和定向通知。开发 Compose 在 RabbitMQ 容器中启用 [MQTT 插件](../deploy/docker-compose/rabbitmq/enabled_plugins)，两条通道分别检查连接、订阅和消费情况。
