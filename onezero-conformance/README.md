# LEX 的 oneZero FIX 4.4 一致性工具

本目录是独立的 Go 测试程序。Java 适配器的离线测试和 UAT 对账步骤见 [FIX 验证指南](../docs/Onezero-FIX-Test-Guide.md)。

## 运行条件

[driver.go](driver.go) 和 [订单用例](part4_5_6_order.go) 引用 `decode/utils/onezero`。当前仓库没有随附该 SDK、`go.mod` 或 `go.work`。运行这些目标需要能解析上述依赖的 Go 工作区。仅安装 Go 无法补齐 SDK。

1. 参考 [配置模板](configs/conformance.yaml.example) 准备仓库外的测试配置。[加载器](config.go) 支持展开环境变量。按实际授权配置 Quote、Trade 和 Inquiry 会话。
2. 检查日志目录的写权限和保密范围。即使只列出用例，程序也会先加载配置并创建日志目录。
3. 在 LEX 仓库根目录执行 `make list-conformance CONF_CFG=/path/to/local.yaml`，核对注册清单。`-list` 在建立 FIX 连接前返回。

## 执行模式

[main.go](main.go) 的 `-mode` 默认为 `all`。除 `-list` 外，程序先调用 `Connect`，然后才按模式、Part 或用例编号筛选。`make conformance-report` 使用 `-mode verify`，同样会建立连接。需要离线查看历史结果时直接阅读已归档报告。

| 入口或参数 | 行为 |
| --- | --- |
| `make conformance` | 构建并执行测试，可能向 LP 发送指令。仅在批准的 UAT 窗口运行 |
| `-part`、`-case` | 选择章节或单项用例 |
| `-mode auto`、`assisted`、`verify` | 选择自动、协助或验证类用例 |
| `-keepalive`、`-subscribe` | 保持启用的会话，可订阅指定品种，不执行用例 |
| `-report-out` | 指定 Markdown 报告，默认写到日志目录的 `report.md` |

同一组会话标识不要同时分配给 Java 服务与测试进程。FIX 原始报文可能含登录信息和交易标识，交付前另行脱敏。

## 用例范围

| Part | 已实现 | 范围摘要 |
| --- | --- | --- |
| 1 | 9 (1.a–1.i) | Logon / HB / Logout / 错误密码 / ResetSeq / Resend |
| 2 | 6 (2.a–2.f) | 8/9/35 顺序、34/49/56 必填、554 仅 35=A、131 仅行情请求 |
| 3 | 6 (3.a–3.f) | 单/多品种 Subscribe / Unsubscribe / Reject / 多档 / OZ 主推 35=Z |
| 4 | 5 (4.a–4.e) | MDReqID 唯一 / 263=1 / 267≥2 + 269=0/1 / 146 计数 / 35=Y 反向匹配 |
| 5 | 8 (5.a–5.h) | a Pending、b Filled、c TIF×OrdType 矩阵、d 跨会话 ClOrdID、e 部分成交+取消、f Reject、g 主动撤、h OBO |
| 6 | 5 (6.a–6.e) | ClOrdID 唯一 / 35=D 必填 / 35=8 必填 / CumQty 终值 / OrigClOrdID 匹配 |
| 7 | 2 (7.a/b) | OZ 触发 35=f；字段级校验 |
| 8 | 4 (Pos/Coll × a/b) | 持仓/保证金请求 + 计数核对 |
| 9 | 6 (Pos/Coll × a/b/c) | ID 一致 / TotNumReports 一致 / 字段含 OZ 私有 8880-8882 |

[中文计划](oneZero-FIX-4.4-一致性测试计划.md)和[协助清单](OZ-Assistance-Required.md)用于安排测试。[历史报告](Conformance-Report.md)与[邮件草稿](Submission-Email.md)保留当时的参与方与结果。用例登记、测试通过和供应商签署是三个不同状态。
