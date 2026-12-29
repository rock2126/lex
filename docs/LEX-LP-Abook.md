# LEX 的 LP 对冲与成交核对

LEX 在内部成交事务中登记对冲需求。派单任务在事务外联系 LP。客户订单、内部成交、对冲指令和 LP 成交回报要分别核对。一张客户订单可以对应多条对冲指令，每条指令都有独立的编号和派发状态。

## 从内部成交到 LP 回报

![对冲派单、提交回执与成交回报](diagrams/hedge.svg)

<details>
<summary>查看 Mermaid 流程定义</summary>

```mermaid
sequenceDiagram
    participant C as trade-core
    participant D as 对冲账本
    participant J as HedgeDispatchService
    participant M as trade-market
    participant L as oneZero / PrimeXM
    C->>D: 在持仓事务内登记成交与分配
    opt 有待发送的对冲指令
        J->>D: 领取并提交状态变更 0 → 7
        J->>M: submitHedge
        M->>L: NewOrderSingle
        alt 返回匹配的 ClOrdID
            M-->>J: VH 加对冲指令 ID
            J->>D: 仍为 7 时更新为 1
        else 超时或回执不符
            Note over J,D: 保留未确认状态并按原标识核对
        end
        L-->>M: ExecutionReport
        M->>M: 持久化回报并按流投递
        M->>C: lpCallback
        C->>D: 核对累计量并更新摘要
    end
```

</details>

### 登记与分配

| 数据 | 用途 |
| --- | --- |
| `trade_hedge_fill` | 按内部成交 ID 去重，重复登记不再创建对冲指令 |
| `trade_hedge_lot` | 保存开仓批次、方向、合约大小、手数与原始 LP 来源。B-Book 批次的来源为空 |
| `trade_hedge_allocation` | 对同一持仓的反向开仓批次按成交 ID 顺序分配内部平仓量 |
| `trade_hedge_leg` | 保存开平指令、原始来源、委托量、已成交量、状态及回报 |
| `trade_lp_report_delivery` | 行情服务持久化回报，按流领取并重试投递 |
| `trade_orders` | 汇总 `lp_name` 和 `hedge_status`，多来源可显示 `MULTIPLE` |

[HedgeFillLedger.record](../trade-service/trade-core/src/main/java/org/trade/core/service/HedgeFillLedger.java) 必须在已有事务内执行。A-Book 开仓缺少来源时抛出异常。平仓沿用开仓来源，切换配置不会让已有 B-Book 批次产生外部平仓。

平仓可分配量取决于 LP 已确认的开仓量。尚未终结的平仓指令保留其委托量。迟到的开仓回报可以释放新的可分配量。平仓终态有未成交余量时，代码限制补发次数，超过上限需要对账。

### 派单与接口

[派单任务](../trade-service/trade-core/src/main/java/org/trade/core/service/HedgeDispatchService.java) 每轮结束后等待 250 毫秒，再按 ID 取最多 32 条待发记录。领取时用条件更新把状态从 0 改为 7。调用返回的 [ClOrdID](../trade-service-api/trade-market-api/src/main/java/org/trade/market/vo/HedgeLegId.java) 应为 `VH` 加十进制的对冲指令 ID。

[行情服务控制器](../trade-service/trade-market/src/main/java/org/trade/market/api/LpApiController.java) 使用以下服务内路径。通过网关访问时还要核对路由和授权。

| 方法与路径 | 请求与结果 |
| --- | --- |
| `GET /tradeMarket/hedge/symbols` | 按 `quoteSourceCode` 查询来源品种列表 |
| `POST /tradeMarket/hedge/submit` | 按来源代码找到已启用的适配器，校验订单 ID、品种、买卖方向和正数量，成功时返回 ClOrdID |
| `POST /tradeMarket/hedge/cancel` | 按来源、订单 ID 和原 ClOrdID 请求撤单。同一订单有多条有效对冲指令时，必须指定要撤销的指令 |

[行情源类型](../trade-service-api/trade-market-api/src/main/java/org/trade/market/enums/QuoteSourceType.java) 包括 MT5、PrimeXM、oneZero。FIX 派单与撤单实现见 [PrimeXM](../trade-quote-adapter/trade-quote-primexm/) 和 [oneZero](../trade-quote-adapter/trade-quote-onezero/)。MT5 的报价与历史数据见[适配器说明](../trade-quote-adapter/trade-quote-mt5/README.md)。

### 回报与异常

[LpReportDeliveryService](../trade-service/trade-market/src/main/java/org/trade/market/service/impl/LpReportDeliveryService.java) 持久化回报后调用 `IOrdersClient.lpCallback`。投递重试只重发回报。核对同一指令时同时检查来源、ClOrdID、LP 订单号和累计成交量。

| 现象 | 核对步骤 |
| --- | --- |
| 客户已成交但对冲未确认 | 查成交与开仓批次，再查对冲指令状态。状态 7 可能已经发到 LP，先查原指令，避免重复下单 |
| 返回提交成功 | 核对回执和执行报告。状态 1 表示已发送，最终成交量以回报为准 |
| 平仓量小于内部平仓量 | 核对已确认开仓量、其他平仓指令的预留量、拒单和撤单终态 |
| LP 已成交但订单汇总未变 | 核对回报投递表与核心回调，再检查同一订单的其他对冲指令是否仍未确认 |

[账本测试](../trade-service/trade-core/src/test/java/org/trade/core/service/HedgeFillLedgerTest.java) 覆盖回滚、路由变化、部分成交、迟到回报和补发上限。[FIX 测试指南](Onezero-FIX-Test-Guide.md)列出离线验证命令和外部联调边界。
