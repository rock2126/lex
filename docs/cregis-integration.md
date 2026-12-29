# LEX 与 Cregis USDT 充提接入

LEX 使用 Cregis WaaS 子地址模式：交易账户分配收款地址，到账回调记账，客户申请提币并扣款，管理员审核后提交 Cregis，最终回调确认成功或失败。实际联调需要商户自己的项目配置。

## 部署和配置

1. 按[数据库部署说明](../deploy/database/README.md)初始化或核对支付数据库。基线已包含支付幂等凭据、地址账户绑定、回调收件箱与渠道 Token ID。确认结构后发布 trade-core、trade-payment 和管理端。
2. 在管理端支付渠道的系统对接配置中填写项目 ID（`channelMenchantNo`）、API Key（`channelApiKey`）、项目 Base URL（`channelApiUrl`）和 Token ID（`channelTokenId`）。Base URL 从 Cregis App 的 WaaS 项目设置复制，不默认套用统一 API 域名。支付服务使用 Maven Central 的 `com.cregis:cregis-sdk-core:1.1.0`，按当前渠道创建客户端。项目 ID 使用 Cregis 分配的十进制正整数。
3. 每条网络分别配置入金和出金渠道。渠道链标识 `channelNoValue` 使用项目支持币种中的 `chain_id`；`symbol` 由渠道关联汇率币种生成，例如 USDT。`channelNo` 是 LEX 内部渠道编码，可以是 `usdt_trc20`，不可当作 Cregis 币种标识。后台通道编号来自支付渠道字典，需确保对应字典项的 key 是项目实际 `chain_id`；不要选择合约地址或遗留占位值。
4. 可先保存关闭状态的渠道，再用管理员鉴权访问 `GET /trade-payment/paymentApi/channelConfig/cregisCoins?id=<渠道ID>`。它只查询币种，不创建地址、不提币。入金核对 `address_coins`，出金核对 `payout_coins`，从对应项目和网络复制 `token_id`。提币请求会自动构造 `chain_id@token_id`；USDT 的 Token ID 是代币合约，不能填 USDT 字样或原生币 ID。
5. 在 Nacos 配置公网 HTTPS 回调地址和 Cregis 实际回调源 IP。Compose 内部服务名仅在容器网络可解析，外部供应商无法访问。项目的 API 请求 IP 白名单也要加入 LEX 服务实际出口 IP。

```yaml
callback:
  recharge:
    uri: https://pay.example.com/trade-payment/paymentApi/callbackLog/recharge
  withdrawal:
    uri: https://pay.example.com/trade-payment/paymentApi/callbackLog/withdrawal
channel:
  ipAddress: "<供应商确认的回调IP，多个用逗号分隔>"
```

若反向代理使用 `/api` 前缀，按实际网关路由调整公网 URL。代理应覆盖客户端传入的转发 IP 头，只转发可信来源信息。两个回调入口已在网关和服务内放行登录鉴权，仍要求渠道密钥验签及源 IP 白名单；无需在 URL 传 API Key。项目 ID、链和 Token ID 参与渠道匹配；回调的 currency 是供应商显示名称，不作为平台 symbol 使用。验签使用原始 JSON 中的全部字段，通过验签后再存入回调收件箱。

入金订单有效期默认 **5 分钟**，由 `cancel.order.time` 配置，前端使用接口返回的 `canncelOrderTime` 显示倒计时；前端兜底时长也为 5 分钟。实际环境以生效配置为准。银行入金提交凭证后的审核流程沿用既有逻辑。已经关闭的订单不会因延长有效期自动恢复。

客户端出入金记录选择“全部账户”时省略空账户筛选；入金查询也将空字符串或空白账户 ID 视为未指定账户，仍强制限定当前登录用户。查询失败不再伪装成成功的空列表。金额字段的空值处理见下节。

## Fiat / Crypto 页面与金额

入金和出金入口按 Fiat、Crypto 分类，Crypto 按币种合并网络。链上入金先选择本人交易账户并输入申请充值金额，再进入网络与付款页；网络、限额、手续费和汇率来自已有渠道配置。切换网络会清除原地址，重新查询对应渠道的账户订单；已有不同金额的待支付订单不会被静默覆盖。页面保留 5 分钟有效期，金额最多六位小数，不提供未启用或未配置的网络。

复用现有订单字段，不新增金额字段或数据库迁移：`base_order_amount` 保存申请入账金额，`order_amount` 在付款前保存应付币数、到账后记录实际转入币数，`base_receipt_amount` 仅在到账处理后记录实际净入账。客户端通过已有订单详情接口读取金额、订单号、汇率和手续费，创建订单响应不重复扩展这些字段。到账记账仍以回调实际金额计算，不能按申请金额直接加款；申请金额不会被到账金额覆盖。历史未确定金额保持 NULL，相关金额字段单独返回 null，列表显示“—”，不批量回填为 0，不修改全局数字序列化规则。

出金表单同样支持 Fiat / Crypto 分类与对应渠道选择，切换渠道清除原收款资料并重算手续费，保留原密码、验证码与管理员审核流程。渠道启用状态、限额、手续费和汇率取自目标环境。新库的渠道初值见配置基线。

## 业务验证

涉及转账、提币和审核的用例仅在授权测试环境执行。

- 同一用户、交易账户和渠道完成一笔入金后，再创建订单应复用绑定地址；地址不得分配给其他账户。TRC20 与 ERC20 分开验证。
- 在客户端创建入金订单后向返回地址小额转账，核对订单、交易账户余额与链上流水。回调重复推送不得再次加款；签名或 Token 被改动的通知不得入账。
- 现有入金订单有超时机制。没有待支付订单、订单已超时或同一地址连续到账多笔时，未匹配通知会留在回调收件箱，需人工核对，不能将固定地址理解为任意时间无订单自动入账。
- 客户申请提币后先核对扣款已确认；管理员审核通过才调用 Cregis。接口返回渠道流水号只代表受理，最终成功以验签后的成功回调为准。
- Cregis 处理超时或响应不确定时订单保留提币中，按原订单号核对供应商结果，不重复提交或直接退款。失败终态回调才按既有流程幂等退回账户。
- 回调处理失败后默认每 30 秒扫描重试，最多 10 次；未匹配到账和超过重试次数的记录需人工处理。

## 联调与回归

[回调控制器](../trade-service/trade-payment/src/main/java/org/trade/payment/api/CallbackLogApiController.java) 接收 `POST` 请求。先检查网关和代理是否保留请求体，再核对签名、渠道和订单状态。需要测试隧道时使用[独立 Compose](../deploy/docker-compose/docker-compose_cloudflared.yml)，确认外部网络 `lex_dev_net` 已存在。通过 `CLOUDFLARED_TOKEN_FILE` 指向仓库外的只读令牌文件。隧道连通、签名校验、实际记账要分别验收。

在根目录运行以下测试，验证原始数字字段、附加字段和签名校验。测试不会发起真实转账。

```sh
mvn -s .mvn/settings.xml -pl trade-service/trade-payment -am \
  -Dtest=CregisCallbackVerifierTest,CregisWebhookTest -Dsurefire.failIfNoSpecifiedTests=false test
```

2026 年 12 月 1 日的本地记录覆盖了隧道连接、回调地址配置和地址归属查询，未证明实际链上充提成功。历史项目地址、套餐额度及通道参数不作为新环境默认值。归集和费用按商户当前项目单独核对。
