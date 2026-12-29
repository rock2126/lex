# LEX 与 oneZero FIX 4.4 验证指南

先验证 Java 适配器和对冲账本，再在获准的 UAT 环境核对会话与回报。Go 一致性工具独立维护，见[依赖和运行限制](../onezero-conformance/README.md)。协议字段可查[中文参考](onezero-fix-4.4-taker-api-zh.md)。

## LEX 接入资料

文件名中的 LEX 表示项目归属。原件内的协议版本、供应商条款与外部身份保持原样。按对应保密约定访问，申请表中的既有身份不能直接用于新会话。

[Taker API 1.16.3](LEX-oneZero-FIX-4.4-Taker-ESP-1.16.3.pdf) · [Taker API 1.16.5](LEX-oneZero-FIX-4.4-Taker-ESP-1.16.5-2026-12-03.pdf) · [一致性要求 1.4](LEX-oneZero-FIX-4.4-Conformance-1.4.pdf) · [外部 FIX 申请表](LEX-oneZero-External-FIX-API-Request-Form.docx) · [一致性工具附带版本](../onezero-conformance/LEX-oneZero-FIX-4.4-Conformance.pdf)

## 本地回归

在已安装框架依赖的仓库根目录使用 JDK 17。首次构建见 [LEX 构建说明](../README.md)。

```sh
mvn -s .mvn/settings.xml -pl trade-service/trade-core,trade-service/trade-market -am \
  -Dtest=HedgeFillLedgerTest,HedgeFixTest -Dsurefire.failIfNoSpecifiedTests=false test
```

确认两组测试都实际执行，且失败和错误数为零。测试覆盖本地账本和模拟 FIX 发送。失败分支会产生发送错误日志，应同时看 Surefire 结果。

| 检查项 | 当前实现或断言 |
| --- | --- |
| 数量 | `qty` 表示手数。`contractSize` 必须为正。0.01 手乘以 100000，FIX `OrderQty(38)` 为 1000 |
| 类型与时效 | 正价生成 Limit 并带 `Price(44)`，否则为 Market。oneZero 适配器两种类型均设置 `TimeInForce(59)=3`，即 IOC |
| 成交关联 | 有 `legId` 的派单使用稳定的 `ClOrdID(11)`。部分成交后继续核对同一原始指令 |
| 撤单 | 同一订单存在多条活动腿时，只有订单 ID 不能确定撤销目标。给出原 ClOrdID，并核对撤单报告 |
| 迟到与重复 | 核对已成交量、预留量和剩余可平量。回报重放不得重复派发同一数量 |

实现见 [StreamInitiator](../trade-quote-adapter/trade-quote-onezero/src/main/java/org/trade/market/onezero/market/StreamInitiator.java)、[HedgeFixTest](../trade-service/trade-market/src/test/java/org/trade/market/hedge/HedgeFixTest.java) 和[账本测试](../trade-service/trade-core/src/test/java/org/trade/core/service/HedgeFillLedgerTest.java)。

## UAT 核对顺序

1. 与 LP 确认测试环境、行情和交易会话、品种授权、数量单位及测试窗口。确认同一 CompID 对没有其他客户端占用。连接参数由环境注入。
2. 分别核对 Quote 和 Trade 的 Logon 响应及心跳。若登录后立即断开，先核对会话占用、来源白名单和序号约定。
3. 通过获准的服务入口查询 `GET /tradeMarket/hedge/symbols?quoteSourceCode=<来源代码>`。结果为空时检查行情源状态、SecurityList 回报和映射。品种列表不能证明交易会话已就绪。
4. 仅在获准的下单测试中使用指定账户和限额。按[对冲接口](LEX-LP-Abook.md)区分内部成交、提交回执、执行回报和撤单回报。提交成功只表明返回了指令标识。
5. 比对 `ExecutionReport(35=8)` 的 `ExecType(150)`、`OrdStatus(39)`、`CumQty(14)` 和 `LeavesQty(151)`。出现 `OrderCancelReject(35=9)` 时核对原指令状态。超时先对账，禁止凭超时结果重发。
6. 留存脱敏的用例编号、时间、方向、数量、预期及实际状态。不要粘贴登录报文、会话凭据、原始订单号或客户信息。

## 2026 年 4 月 15 日记录

当日 TC-01 在行情会话断开时返回空列表。TC-02、03、08 记录了 EURUSD 或 GBPUSD 的市价成交。TC-04、05 在当时版本观察到限价单进入 PendingNew 后撤销。TC-06、07 分别观察到对已成交订单和无效指令的撤单拒绝。

当前适配器对带价单设置 IOC，复验 TC-04、05 时应按立即成交或撤销的语义检查，不应要求限价单持续挂在 LP。历史记录未覆盖当前环境的连通性或一致性认证。
