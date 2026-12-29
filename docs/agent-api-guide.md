# LEX Agent & ChatGPT Custom GPT Actions 接入指南

本文档面向券商运维、量化研发与 AI Agent 集成方，完整说明如何通过 **Manager API Key (`lex_mk_*`)** 与 **Trading API Key (`lex_tk_*`)** 安全接入 LEX 平台 API、配置 **ChatGPT Custom GPT Actions**、构建 **MCP / Python / curl** 自动化工作流，并详细列出 18 模块权限矩阵、CIDR IP 白名单、账户范围隔离、Webhook HMAC-SHA256 验签与错误码规范。

- 运行时 OpenAPI 3.1.0 Schema（公开只读）：`GET /api/agent/v1/openapi.json`（或直连网关 `GET /agent/v1/openapi.json`）
- 仓库静态参考 Schema：[openapi-agent-v1.json](./openapi-agent-v1.json)
- 身份与权限自检接口：`GET /api/agent/v1/whoami`（网关路径 `GET /agent/v1/whoami`）

---

## 1. Manager API Key 与 Trading API Key 概览及最小权限安全模型

LEX 提供两种用途清晰隔离的外部 API Key，所有密钥均在 `blade-gateway` 网关层（`ApiKeyGatewayFilter`，优先级 `-110`，先于 `AuthFilter` `-100`）执行 **默认拒绝（Fail-Closed）** 校验。

### 1.1 两种 API Key 对比

| 维度 | Manager API Key (`lex_mk_*`) | Trading API Key (`lex_tk_*`) |
| --- | --- | --- |
| 密钥前缀 | `lex_mk_` + 32 字节 URL-safe Base64 随机串 | `lex_tk_` + 32 字节 URL-safe Base64 随机串 |
| 典型场景 | CRM 运营分析、清结算对账、风控巡检、ChatGPT 管理助手、合作券商集成 | 量化交易策略、程序化下单、行情订阅与持仓监控 Agent |
| 权限控制模型 | 18 个业务模块精细矩阵（10 个读写模块 + 8 个只读模块） | 行情/品种/账户/持仓只读 + 可选 7 种交易指令 × 6 种订单类型 + 可选开户 |
| CRM / 系统管理接口 | 按模块矩阵授信（`VIEW` / `EDIT`） | **一律拒绝（HTTP 403）** |
| 交易写操作开关 | 需同时具备 `order:EDIT` 且 `allowTradeRequest = true` | 需 `allowTradeRequest = true`（即已选至少 1 项交易指令与 1 项订单类型）且指令/订单类型匹配 |
| 开户能力 | 需 `account:EDIT` | 需勾选 `allowCreateAccount = true` 且配置 `accountGroupScope` |
| 账户范围控制 | `accountGroupScope` + 可选 `restrictSpecificAccounts` + `allowedAccountIds` / `excludedAccountIds` | `defaultAccountGroup`（仅行情）+ `accountGroupScope` + `allowedAccountIds` / `excludedAccountIds` |
| 品种范围控制 | `symbolGroupScope`（默认 `*`，留空按 `*` 处理） | 由 `defaultAccountGroup` 决定默认行情品种 |
| 密钥自身管理接口 | **禁止访问（HTTP 403，防自提权）** | **禁止访问（HTTP 403，防自提权）** |

### 1.2 安全与隔离架构

1. **零明文落盘与日志脱敏**
   - 密钥仅在创建或重置时**一次性**返回明文；服务端数据库与 Redis 仅保存 SHA-256 哈希（`blade:apikey:hash:<sha256>`）及掩码（如 `lex_mk_abcd****wxyz`）。
   - 网关请求日志（`GlobalRequestLogFilter` / `RequestProvider`）会自动脱敏 `X-API-Key` 与 `Authorization: Bearer lex_*`，不会打印明文密钥。
   - CRM 内置「在线测试 API Key」仅使用组件内存态，绝不写入 `localStorage` / `sessionStorage` / Cookie。
2. **反伪造与防自提权**
   - `ApiKeyGatewayFilter` 在鉴权前**无条件剥离**外部请求自带的任何 `X-Api-Key-*` 内部透传头，防止调用方伪造身份或账户范围。
   - 任何 API Key 均**禁止**调用 `/manager-api-key/**`、`/blade-system/manager-api-key/**` 以及 `/internal/**`（网关直接返回 `403 权限不足`，且 `/internal/manager-api-key/**` 已加入 `AuthFilter.INTERNAL_ONLY_URL`）。
3. **网关验证与短周期临时 JWT**
   - 外部请求携带 `Authorization: Bearer <API_KEY>` 或 `X-API-Key: <API_KEY>` 进入网关后，网关计算 `SHA-256` 并先查 Redis 缓存；缓存未命中时通过内网回源 `http://blade-system/internal/manager-api-key/resolve?secretHash=...` 并回填缓存（10 分钟 TTL）。
   - 校验顺序：**密钥有效性（401）→ 启用状态（403）→ CIDR IP 白名单（403）→ 禁止路径/防自提权（403）→ 账户 ID 范围（403）→ 模块/交易策略（403）**。
   - 校验通过后，网关移除原始外部密钥头，签发 **60 秒短周期临时 BladeX JWT**（`client_id=lex-agent-api`，`api_key_auth=true`），注入 `Blade-Auth`、`Tenant-Id` 与可信 `X-Api-Key-*` 头再转发至下游微服务。
4. **最小权限最佳实践**
   - **只读分析型 GPT / Agent**：创建 Manager Key，取消勾选 `允许执行交易请求`（`allowTradeRequest=false`），仅勾选所需模块的 `查看（VIEW）` 权限。
   - **程序化交易型 Agent**：优先使用 Trading Key，仅勾选所需 `tradeInstructions` 与 `orderTypes`，并通过 `allowedAccountIds` 锁定到指定测试/实盘账户。
   - **独立隔离**：按业务线或 Agent 分别建 Key，避免复用同一把高权限密钥；固定出口服务器务必配置 CIDR IP 白名单；定期在 CRM 执行「重置密钥」。

---

## 2. 在 LEX CRM（`/settings/api-keys`）创建最小权限 API Key

具备管理员权限或 `settings:api-keys` 菜单权限的账号（如 `administrator`、`senior` 角色）可在 CRM 后台完成全生命周期管理。

### 操作步骤

1. 登录 LEX CRM 后台，进入 **设置 → API Key**（路由：`/settings/api-keys`）。
2. 在顶部类型切换器选择 **Manager** 或 **Trading**，点击右上角 **添加 Manager API Key**（或 **添加 Trading API Key**）；新建弹窗内也支持直接切换 `Manager` / `Trading` 类型（保存后类型不可修改）。
3. 填写 **基本信息**：
   - **名称**：清晰标识调用方与环境，如 `chatgpt-ops-readonly` 或 `quant-xauusd-trader`（最长 256 字符，租户内唯一）。
   - **状态**：默认为 `启用（ENABLED）`；切为 `禁用（DISABLED）` 后该密钥所有调用立即返回 `HTTP 403 权限不足`。
   - **备注**：可选，记录负责人与用途。
4. 配置 **数据权限**：
   - **Manager Key**：
     - **交易账户（组）范围（`accountGroupScope`）**：支持通配符 `*` 与排除符 `!`，例如 `Real/*, !Real/VIP/*`，默认 `*`。
     - **允许执行交易请求（`allowTradeRequest`）**：新建默认勾选（`true`）；**如果仅用于只读查询/报表分析，请务必取消勾选**。
     - **仅允许访问指定的账户（`restrictSpecificAccounts`）**：勾选后需在 `允许访问的交易账户 ID` 中填写英文逗号分隔的正整数账户 ID（如 `100001,100002`）。
     - **排除交易账户 ID（`excludedAccountIds`）**：可选，排除规则优先级高于账户组与允许列表。
     - **品种组范围（`symbolGroupScope`）**：可选，默认 `*`（如 `Forex/*, Metals/*`）。
   - **Trading Key**：
     - **默认账户组（`defaultAccountGroup`）**：必填，选择具体的行情账户组路径（支持 `Demo/`、`Real/`、`Contest/`、`Prop/` 及多级子目录，不支持通配符），仅用于行情与历史报价。
     - **交易账户（组）范围（`accountGroupScope`）**：可连接这些组内的账户；如勾选 `允许在指定的交易账户组下创建交易账户`（`allowCreateAccount`），则此项必填。
     - **额外允许 / 排除交易账户 ID**：英文逗号分隔正整数。
5. 配置 **行为权限 / API 权限**：
   - **Manager Key**：在 18 个模块矩阵中勾选 `查看（VIEW）` 或 `编辑（EDIT）`（勾选 `编辑` 自动包含 `查看`；8 个只读模块仅提供 `查看`）。
   - **Trading Key**：按需勾选 **交易指令**（`OPEN`、`CLOSE`、`CLOSE_BY`、`CLOSE_PARTIAL`、`PENDING`、`CANCEL_PENDING`、`MODIFY`）与 **订单类型**（`BUY`、`BUYLIMIT`、`BUYSTOP`、`SELL`、`SELLLIMIT`、`SELLSTOP`）。未勾选任一指令或订单类型时，自动禁止交易写请求。
6. 配置 **安全与集成（可选）**：
   - **IP 白名单**：每行或英文逗号分隔填写单 IPv4 或 CIDR（如 `203.0.113.10`、`198.51.100.0/24`）；留空表示不限来源 IP。
   - **Webhooks**：填写公网 `https://` 或 `http://` 回调 URL（禁止内网/回环地址），保存后可在列表操作列点击 **测试 Webhook** 验证连通性与签名。
7. 点击 **创建并生成密钥**，在「保存您的 API KEY」弹窗中**立即复制并安全保存一次性明文密钥**（关闭弹窗后无法再次查看；如遗失请点击列表中的 **重置密钥**，旧密钥立即失效）。
8. **在线连通性自检（推荐）**：
   - 点击列表右上角 **ChatGPT / Agent 接入** 按钮打开侧边抽屉。
   - 在 **在线测试 API Key** 卡片中粘贴刚创建的密钥，点击 **测试连通与权限**，验证 `GET /api/agent/v1/whoami` 返回 `HTTP 200` 及预期权限矩阵。

---

## 3. ChatGPT Custom GPT Actions 分步接入指南

LEX 网关原生提供符合 **OpenAPI 3.1.0** 规范且控制在 30 个操作以内（共 **26 个精选操作**）的 Agent Schema，可直接导入 ChatGPT Custom GPT Actions。

### 步骤 1：准备最小权限密钥

- 若构建「运营/风控查询助手」：创建 **Manager API Key**，关闭 `allowTradeRequest`，仅勾选 `customer:VIEW`、`account:VIEW`、`accountGroup:VIEW`、`order:VIEW`、`symbol:VIEW`、`realtimeQuote:VIEW`、`historyQuote:VIEW`、`funding:VIEW` 等只读权限。
- 若构建「交易执行助手」：创建专用 **Manager** 或 **Trading API Key**，启用 `allowTradeRequest`，并严格限制 `allowedAccountIds`（如先绑定 Demo 账户）。
- **IP 白名单提示**：ChatGPT Actions 由 OpenAI 云端出口 IP 发起请求，若启用了 IP 白名单，需确保包含 OpenAI 官方出口网段，或仅在经由固定代理网关转发时开启白名单。

### 步骤 2：导入 OpenAPI 3.1.0 Schema

1. 打开 ChatGPT → **Explore GPTs → Create → Configure → Actions → Create new action**。
2. 点击 **Import from URL**，填入 OpenAPI Schema 地址：
   - **经由 CRM Nginx 代理（推荐）**：
     ```text
     https://<your-crm-domain>/api/agent/v1/openapi.json?basePath=/api
     ```
     > **说明**：`lex-crm-manager/nginx.conf` 会将 `/api/*` 重写为 `/*` 转发给 `blade-gateway:8000` 并透传 `X-Forwarded-Proto` 与 `X-Forwarded-Prefix: /api`，因此不带参数或带 `?basePath=/api` 均可自动将 `servers[0].url` 渲染为 `https://<your-crm-domain>/api`；显式保留 `?basePath=/api` 可确保在自定义反向代理下同样稳定命中 `/api/...` 代理路径。
   - **直连 API 网关域名**：
     ```text
     https://<your-gateway-domain>/agent/v1/openapi.json
     ```
     此时 `servers[0].url` 自动渲染为 `https://<your-gateway-domain>`。
3. 导入成功后，ChatGPT Actions 面板将列出 26 个清晰命名的操作（`getApiKeyWhoami`、`listCustomers`、`listPositions`、`getRealtimeTicker`、`createTradeOrder` 等）。离线调试或需要静态文件导入时，也可直接复制 [openapi-agent-v1.json](./openapi-agent-v1.json) 并将 `servers[0].url` 替换为你的实际域名。

### 步骤 3：配置 Authentication（二选一）

在 Actions 页面点击 **Authentication**，选择 **API Key**：

- **方式 A（推荐）：Bearer**
  - Authentication Type：`API Key`
  - Auth Type：`Bearer`
  - API Key：粘贴完整密钥（`lex_mk_...` 或 `lex_tk_...`）
  - 对应请求头：`Authorization: Bearer <API_KEY>`
- **方式 B：Custom Header**
  - Authentication Type：`API Key`
  - Auth Type：`Custom`
  - Custom Header Name：`X-API-Key`
  - API Key：粘贴完整密钥（`lex_mk_...` 或 `lex_tk_...`）
  - 对应请求头：`X-API-Key: <API_KEY>`

### 步骤 4：配置 GPT Instructions（推荐模板）

在 GPT 的 **Instructions** 中加入如下安全行为约束：

```text
你是 LEX 交易与 CRM 平台的智能助手。
1. 在首次执行业务查询或交易前，先调用 getApiKeyWhoami 确认当前 API Key 的类型、状态、账户范围、已授权模块与 allowTradeRequest 开关。
2. 仅在已授权范围内回答问题；遇到 HTTP 403 权限不足时，明确说明缺少的权限模块或开关，切勿反复重试。
3. 严禁在未经用户明确二次确认的情况下调用下单、平仓、撤单、改单或修改止盈止损接口；执行前必须向用户完整复述账户 ID、品种、方向、手数、价格与止盈止损。
4. 不要输出或要求用户在对话中粘贴明文 API Key。
```

### 步骤 5：隐私政策与交易写操作二次确认（Confirmations）

1. **Consequential 操作标记**：Schema 中所有 22 个查询与 `whoami` 接口均标记 `"x-openai-isConsequential": false`，而 4 个交易写操作均显式标记 `"x-openai-isConsequential": true`：
   - `createTradeOrder`（`POST /trade-core/coreApi/orders/createOrder`）
   - `cancelPendingOrder`（`POST /trade-core/coreApi/orders/orderCancel`）
   - `modifyPendingOrder`（`POST /trade-core/coreApi/orders/orderEdit`）
   - `modifyPositionStopProfitLoss`（`POST /trade-core/coreApi/orders/stopProfitLoss`）
2. **人工确认策略**：在 ChatGPT Actions 列表里，**务必保持上述 4 个写操作为 `Always ask`（每次询问用户确认）**，切勿设为 `Always allow`。
3. **Privacy Policy 与数据合规**：如需将 GPT 分享给团队或公开发布，必须填写有效的 **Privacy Policy URL**；同时避免将含客户个人敏感信息（PII）的 Manager Key 暴露在非受控的公开 GPT 中。

### 步骤 6：点击 Test 验证

在 Actions 操作列表中点击 `getApiKeyWhoami` 右侧的 **Test** 按钮，确认返回 `HTTP 200` 且 `data.status == "ENABLED"`，即可开始使用。

---

## 4. AI Agent / MCP / Python / curl 快速上手

> **环境变量约定**：所有示例均从环境变量读取密钥与地址，**严禁将明文 API Key 硬编码或提交至 Git 仓库**。
>
> ```bash
> export LEX_API_BASE_URL="https://crm.example.com/api"
> export LEX_API_KEY="lex_mk_replace_with_your_key"
> ```

### 4.1 curl 快速示例

#### 1) 身份与权限自检（`GET /agent/v1/whoami`）

使用 `X-API-Key` 请求头：

```bash
curl -sS "${LEX_API_BASE_URL}/agent/v1/whoami" \
  -H "X-API-Key: ${LEX_API_KEY}" \
  -H "Accept: application/json"
```

或使用 `Authorization: Bearer` 请求头：

```bash
curl -sS "${LEX_API_BASE_URL}/agent/v1/whoami" \
  -H "Authorization: Bearer ${LEX_API_KEY}" \
  -H "Accept: application/json"
```

成功响应示例（`HTTP 200`，绝不返回密钥明文、哈希、原始 IP 列表或 Webhook 明文 URL）：

```json
{
  "code": 200,
  "success": true,
  "msg": "操作成功",
  "data": {
    "keyId": "1890000000000000001",
    "tenantId": "000000",
    "name": "chatgpt-ops-agent",
    "keyType": "MANAGER",
    "status": "ENABLED",
    "allowTradeRequest": false,
    "allowCreateAccount": false,
    "accountGroupScope": "Real/*, !Real/VIP/*",
    "allowedAccountIds": ["100001", "100002"],
    "excludedAccountIds": ["100099"],
    "symbolGroupScope": "*",
    "defaultAccountGroup": "",
    "actionPermissions": {
      "customer": ["VIEW"],
      "account": ["VIEW"],
      "accountGroup": ["VIEW"],
      "order": ["VIEW"],
      "symbol": ["VIEW"],
      "realtimeQuote": ["VIEW"],
      "historyQuote": ["VIEW"],
      "funding": ["VIEW"]
    },
    "tradeInstructions": [],
    "orderTypes": [],
    "ipWhitelistConfigured": true,
    "webhookConfigured": true
  }
}
```

#### 2) 查询客户、账户、持仓与实时行情

```bash
# 查询客户列表（Manager: customer:VIEW）
curl -sS "${LEX_API_BASE_URL}/trade-crm/crmApi/client/list?current=1&size=20" \
  -H "X-API-Key: ${LEX_API_KEY}"

# 查询交易账户列表（Manager: account:VIEW）
curl -sS "${LEX_API_BASE_URL}/trade-core/coreApi/account/list?current=1&size=20" \
  -H "X-API-Key: ${LEX_API_KEY}"

# 查询当前持仓（Manager: order:VIEW 或 Trading Key）
curl -sS "${LEX_API_BASE_URL}/trade-core/coreApi/orders/bgaOrderPage?current=1&size=20&tradeAccountId=100001" \
  -H "X-API-Key: ${LEX_API_KEY}"

# 查询实时行情 Ticker（Manager: realtimeQuote:VIEW 或 Trading Key）
curl -sS "${LEX_API_BASE_URL}/trade-market/marketApi/kline/symbol/newTicker/EURUSD" \
  -H "X-API-Key: ${LEX_API_KEY}"

# 查询历史 K 线（Manager: historyQuote:VIEW 或 Trading Key）
curl -sS "${LEX_API_BASE_URL}/trade-market/marketApi/kline/symbol/klineList?symbol=EURUSD&klineType=1hour&size=50" \
  -H "X-API-Key: ${LEX_API_KEY}"
```

#### 3) 下单与平仓（需启用 `allowTradeRequest=true`）

> - Manager Key 需同时满足 `order:EDIT` 且 `allowTradeRequest=true`。
> - Trading Key 需在 `tradeInstructions` 与 `orderTypes` 中包含对应指令与订单类型，建议显式传入 `X-Trade-Instruction`（或查询参数 `instruction`）与 `X-Order-Type`（或查询参数 `orderType`），并在查询参数中携带 `tradeAccountId` 供网关执行账户范围校验。

市价开仓示例：

```bash
curl -sS -X POST "${LEX_API_BASE_URL}/trade-core/coreApi/orders/createOrder?tradeAccountId=100001&instruction=OPEN&orderType=BUY" \
  -H "Authorization: Bearer ${LEX_API_KEY}" \
  -H "Content-Type: application/json" \
  -H "X-Trade-Instruction: OPEN" \
  -H "X-Order-Type: BUY" \
  -d '{
    "tradeAccountId": "100001",
    "symbol": "EURUSD",
    "buySell": "BUY",
    "type": "MARKET_ORDER",
    "marginType": "CROSS_MARGIN",
    "orderVolume": 0.1,
    "stopLoss": 1.0750,
    "takeProfit": 1.0950
  }'
```

平仓示例（在 `createOrder` 中传入持仓 ID `executeOrderId`）：

```bash
curl -sS -X POST "${LEX_API_BASE_URL}/trade-core/coreApi/orders/createOrder?tradeAccountId=100001&instruction=CLOSE&orderType=SELL" \
  -H "Authorization: Bearer ${LEX_API_KEY}" \
  -H "Content-Type: application/json" \
  -H "X-Trade-Instruction: CLOSE" \
  -H "X-Order-Type: SELL" \
  -d '{
    "executeOrderId": "900001234567890",
    "tradeAccountId": "100001",
    "symbol": "EURUSD",
    "buySell": "SELL",
    "type": "MARKET_ORDER",
    "orderVolume": 0.1
  }'
```

### 4.2 Python 快速上手示例

依赖：`pip install httpx`

```python
import os
import httpx


class LexAgentClient:
    def __init__(self, base_url: str | None = None, api_key: str | None = None, timeout: float = 15.0):
        self.base_url = (base_url or os.environ["LEX_API_BASE_URL"]).rstrip("/")
        key = api_key or os.environ["LEX_API_KEY"]
        self._client = httpx.Client(
            base_url=self.base_url,
            timeout=timeout,
            headers={
                "X-API-Key": key,
                "Accept": "application/json",
            },
        )

    def whoami(self) -> dict:
        resp = self._client.get("/agent/v1/whoami")
        resp.raise_for_status()
        return resp.json()["data"]

    def list_customers(self, current: int = 1, size: int = 20) -> dict:
        resp = self._client.get("/trade-crm/crmApi/client/list", params={"current": current, "size": size})
        resp.raise_for_status()
        return resp.json()

    def list_accounts(self, current: int = 1, size: int = 20) -> dict:
        resp = self._client.get("/trade-core/coreApi/account/list", params={"current": current, "size": size})
        resp.raise_for_status()
        return resp.json()

    def list_positions(self, trade_account_id: str | None = None, symbol: str | None = None) -> dict:
        params = {"current": 1, "size": 50}
        if trade_account_id:
            params["tradeAccountId"] = trade_account_id
        if symbol:
            params["symbol"] = symbol
        resp = self._client.get("/trade-core/coreApi/orders/bgaOrderPage", params=params)
        resp.raise_for_status()
        return resp.json()

    def get_realtime_ticker(self, symbol: str) -> dict:
        resp = self._client.get(f"/trade-market/marketApi/kline/symbol/newTicker/{symbol}")
        resp.raise_for_status()
        return resp.json()

    def create_order(
        self,
        *,
        trade_account_id: str,
        symbol: str,
        buy_sell: str,
        order_volume: float,
        order_type_exec: str = "MARKET_ORDER",
        instruction: str = "OPEN",
        order_type_policy: str | None = None,
        execute_order_id: str | None = None,
        stop_loss: float | None = None,
        take_profit: float | None = None,
    ) -> dict:
        payload: dict = {
            "tradeAccountId": trade_account_id,
            "symbol": symbol,
            "buySell": buy_sell,
            "type": order_type_exec,
            "orderVolume": order_volume,
        }
        if execute_order_id:
            payload["executeOrderId"] = execute_order_id
        if stop_loss is not None:
            payload["stopLoss"] = stop_loss
        if take_profit is not None:
            payload["takeProfit"] = take_profit

        policy_order_type = order_type_policy or buy_sell
        resp = self._client.post(
            "/trade-core/coreApi/orders/createOrder",
            params={
                "tradeAccountId": trade_account_id,
                "instruction": instruction,
                "orderType": policy_order_type,
            },
            headers={
                "X-Trade-Instruction": instruction,
                "X-Order-Type": policy_order_type,
            },
            json=payload,
        )
        resp.raise_for_status()
        return resp.json()


if __name__ == "__main__":
    client = LexAgentClient()
    profile = client.whoami()
    print(f"Key: {profile['name']} ({profile['keyType']}), allowTradeRequest={profile['allowTradeRequest']}")

    ticker = client.get_realtime_ticker("EURUSD")
    print("EURUSD ticker:", ticker)

    positions = client.list_positions(trade_account_id="100001")
    print("Positions:", positions)

    # 仅在 allowTradeRequest=True 时执行下单 / 平仓
    if profile.get("allowTradeRequest"):
        order_res = client.create_order(
            trade_account_id="100001",
            symbol="EURUSD",
            buy_sell="BUY",
            order_volume=0.1,
            instruction="OPEN",
        )
        print("Order result:", order_res)
```

### 4.3 MCP Server（Model Context Protocol）快速封装示例

使用官方 Python `mcp` SDK（`pip install "mcp[cli]" httpx`），可将 LEX Agent API 封装为 Claude Desktop / Cursor / 自研 Agent 可直接调用的本地 MCP Server：

```python
import os
import httpx
from mcp.server.fastmcp import FastMCP

mcp = FastMCP("lex-trading-agent")

BASE_URL = os.environ["LEX_API_BASE_URL"].rstrip("/")
API_KEY = os.environ["LEX_API_KEY"]
HEADERS = {"Authorization": f"Bearer {API_KEY}", "Accept": "application/json"}


@mcp.tool()
def lex_whoami() -> dict:
    """Inspect active LEX API Key identity, scopes, and granted permissions."""
    with httpx.Client(base_url=BASE_URL, headers=HEADERS, timeout=15.0) as client:
        r = client.get("/agent/v1/whoami")
        r.raise_for_status()
        return r.json()


@mcp.tool()
def lex_list_positions(trade_account_id: str = "", symbol: str = "") -> dict:
    """List open trading positions within API Key scope."""
    params = {"current": 1, "size": 50}
    if trade_account_id:
        params["tradeAccountId"] = trade_account_id
    if symbol:
        params["symbol"] = symbol
    with httpx.Client(base_url=BASE_URL, headers=HEADERS, timeout=15.0) as client:
        r = client.get("/trade-core/coreApi/orders/bgaOrderPage", params=params)
        r.raise_for_status()
        return r.json()


@mcp.tool()
def lex_get_realtime_ticker(symbol: str) -> dict:
    """Get real-time OHLC ticker for a symbol (e.g. EURUSD, XAUUSD)."""
    with httpx.Client(base_url=BASE_URL, headers=HEADERS, timeout=15.0) as client:
        r = client.get(f"/trade-market/marketApi/kline/symbol/newTicker/{symbol}")
        r.raise_for_status()
        return r.json()


@mcp.tool()
def lex_create_or_close_order(
    trade_account_id: str,
    symbol: str,
    buy_sell: str,
    order_volume: float,
    execute_order_id: str = "",
) -> dict:
    """Place a market order or close an existing position (requires allowTradeRequest=true)."""
    instruction = "CLOSE" if execute_order_id else "OPEN"
    payload = {
        "tradeAccountId": trade_account_id,
        "symbol": symbol,
        "buySell": buy_sell,
        "type": "MARKET_ORDER",
        "orderVolume": order_volume,
    }
    if execute_order_id:
        payload["executeOrderId"] = execute_order_id
    with httpx.Client(base_url=BASE_URL, headers=HEADERS, timeout=15.0) as client:
        r = client.post(
            "/trade-core/coreApi/orders/createOrder",
            params={"tradeAccountId": trade_account_id, "instruction": instruction, "orderType": buy_sell},
            headers={"X-Trade-Instruction": instruction, "X-Order-Type": buy_sell},
            json=payload,
        )
        r.raise_for_status()
        return r.json()


if __name__ == "__main__":
    mcp.run()
```

---

## 5. 完整权限矩阵、安全规则、Webhook 验签与错误码

### 5.1 18 模块行为权限矩阵与 API 路径映射表

网关策略引擎 `ApiKeyRoutePolicy` 在剥离可选的 `/api` 及网关服务前缀（`/blade-system`、`/blade-resource`、`/blade-message`、`/blade-email`、`/trade-crm`、`/trade-core`、`/trade-market`、`/trade-payment`、`/trade-operation`、`/trade-social`、`/trade-agent`、`/trade-activity`）后，按最长/声明顺序精确匹配模块。**未命中下表任何路径的请求一律 Fail-Closed 拒绝（HTTP 403）**。

#### A. 特殊系统路径

| 路径 | 允许方法 | 访问策略 |
| --- | --- | --- |
| `/agent/v1/openapi.json` | `GET` | 公开只读（免鉴权），供 ChatGPT Actions / Agent 导入 |
| `/agent/v1/whoami` | `GET`、`HEAD` | 任意**启用**且通过 IP 白名单的 Manager / Trading Key 均可访问；非 GET/HEAD 返回 `403` |
| `/manager-api-key/**`、`/blade-system/manager-api-key/**` | 全部 | **永久禁止（HTTP 403）**，防止 API Key 自我提权或轮换自身 |
| `/internal/**`、`/*/internal/**` | 全部 | **永久禁止（HTTP 403）**，仅限集群内网微服务互调 |

#### B. 10 个读写模块（支持 `VIEW` / `EDIT`；`GET`/`HEAD` 需 `VIEW` 或 `EDIT`，`POST`/`PUT`/`DELETE`/`PATCH` 需 `EDIT`）

| # | 模块 Key (`actionPermissions`) | 中文名称 | 映射 API 路径前缀（去除网关服务前缀后） | 附加约束 / Trading Key 规则 |
| --- | --- | --- | --- | --- |
| 1 | `customer` | 客户 | `/crmApi/client`, `/crm/client`, `/crmApi/clientGroup`, `/crm/clientGroup`, `/crmApi/kycAuth`, `/crm/kycAuth`, `/crmApi/bankCard`, `/crm/bankCard`, `/crmApi/feedback`, `/crmApi/manager`, `/crm/manager`, `/crmApi/user`, `/operationApi/client` | 仅 Manager Key；Trading Key 禁止 |
| 2 | `account` | 账户 | `/coreApi/account/save`, `/trade/account/save`, `/trade/account/submit`, `/coreApi/account`, `/trade/account`, `/coreApi/delayUser`, `/trade/delayUser`, `/trade/moneyRecords` | Trading Key 可读 `/coreApi/account`、`/trade/account`、`/trade/moneyRecords`；写 `/coreApi/account/save`、`/trade/account/save`、`/trade/account/submit` 需 `allowCreateAccount=true` |
| 3 | `accountGroup` | 账户组 | `/coreApi/accountGroup`, `/trade/accountGroup`, `/trade/accountGroupSymbols` | 仅 Manager Key；Trading Key 禁止 |
| 4 | `symbol` | 品种 | `/coreApi/symbols`, `/trade/symbols`, `/trade/symbolConf`, `/coreApi/hotSymbol` | Manager Key 读写；Trading Key 只读 |
| 5 | `symbolGroup` | 品种组 | `/coreApi/symbolGroup`, `/trade/symbolGroup` | Manager Key 读写；Trading Key 只读 |
| 6 | `openAccountSetting` | 开户设置 | `/coreApi/openAccountSetting` | 仅 Manager Key；Trading Key 禁止 |
| 7 | `order` | 订单 | `/coreApi/orders`, `/trade/orders`, `/trade/bagOrder`, `/trade/tradeRecords`, `/operationApi/trading`, `/operationApi/profit`, `/operationApi/hedge` | 写 `/coreApi/orders`、`/trade/orders`、`/trade/bagOrder` 需 `allowTradeRequest=true`；Trading Key 可读订单/持仓/成交历史，写操作还需校验 `tradeInstructions` 与 `orderTypes` |
| 8 | `realtimeQuote` | 实时报价 | `/marketApi/kline/symbol/newTicker`（优先于 `/marketApi/kline`）, `/marketApi/priceStats`, `/marketApi/price`, `/marketApi/quoteSource`, `/market/quoteSource`, `/market/quoteSourceSubAlias`, `/marketApi/public` | Trading Key 可读 `/marketApi/kline/symbol/newTicker`、`/marketApi/priceStats`、`/marketApi/price`、`/marketApi/public`；报价源管理仅 Manager Key |
| 9 | `historyQuote` | 历史报价 | `/marketApi/price/symbol`（优先于 `/marketApi/price`）, `/marketApi/kline`, `/market/symbolKline`, `/marketApi/syncHistory` | Trading Key 可读 `/marketApi/price/symbol`、`/marketApi/kline`、`/market/symbolKline`；同步历史仅 Manager Key |
| 10 | `corporateAction` | 权息数据 | `/coreApi/corporate-action` | 仅 Manager Key；Trading Key 禁止 |

#### C. 8 个只读模块（仅支持 `VIEW`；任何写方法均返回 `HTTP 403 只读模块禁止写操作`）

| # | 模块 Key (`actionPermissions`) | 中文名称 | 映射 API 路径前缀（去除网关服务前缀后） | Trading Key 规则 |
| --- | --- | --- | --- | --- |
| 11 | `funding` | 出入金 | `/paymentApi` | 禁止（仅 Manager Key `VIEW`） |
| 12 | `timeSetting` | 时间 | `/coreApi/systemSet`, `/coreApi/public` | 禁止（仅 Manager Key `VIEW`） |
| 13 | `holiday` | 假期 | `/coreApi/holiday`, `/trade/holiday` | 禁止（仅 Manager Key `VIEW`） |
| 14 | `leverage` | 杠杆 | `/coreApi/leverageRule`, `/coreApi/holdingFeeRule` | 禁止（仅 Manager Key `VIEW`） |
| 15 | `gateway` | 网关 | `/marketApi/gateway`, `/tradeMarket/hedge` | 禁止（仅 Manager Key `VIEW`） |
| 16 | `routing` | 路由 | `/coreApi/routing` | 禁止（仅 Manager Key `VIEW`） |
| 17 | `automation` | 自动化 | `/coreApi/automation` | 禁止（仅 Manager Key `VIEW`） |
| 18 | `security` | 安全 | `/firewall`, `/role`, `/user`, `/menu`, `/dept`, `/post`, `/tenant`, `/param`, `/dict`, `/dict-biz`, `/api/version`, `/attach`, `/oss`, `/sms` | 禁止（仅 Manager Key `VIEW`） |

#### D. Trading Key 指令与订单类型推断规则

对 Trading Key 发起的交易写请求，网关按以下顺序检查 `tradeInstructions` 与 `orderTypes`：
1. 若 `tradeInstructions` 或 `orderTypes` 为空，直接拒绝（`403`）。
2. 优先读取请求头 `X-Trade-Instruction` 或查询参数 `tradeInstruction` / `instruction`（自动转大写并将空格/`-` 归一化为 `_`）。
3. 若调用方未显式传递指令，则按路径后缀自动推断：
   - `/closeby` 或 `/close-by` → 需包含 `CLOSE_BY`
   - `/closepartial` 或 `/close-partial` → 需包含 `CLOSE_PARTIAL`
   - `/close` → 需包含 `CLOSE`
   - `/ordercancel` 或 `/cancel` → 需包含 `CANCEL_PENDING` 或 `CLOSE`
   - `/orderedit`、`/modify`、`/addmargin`、`/extractmargin`、`/stopprofitloss` → 需包含 `MODIFY`
   - `/createorder` → 需包含 `OPEN` 或 `PENDING`
4. 若携带请求头 `X-Order-Type` 或查询参数 `orderType` / `order_type`（归一化移除空格、`_`、`-` 后转大写，如 `BUY_LIMIT` → `BUYLIMIT`），必须命中 `orderTypes`。

---

### 5.2 CIDR IP 白名单规则

由 `ApiKeyCidrMatcher` 与 `ApiKeyGatewayFilter.extractClientIp` 共同强制执行：

1. **客户端 IP 提取优先级**：`X-Forwarded-For` 第一跳 → `X-Real-IP` → TCP `remoteAddress`。
2. **IPv6 归一化**：`::1` / `0:0:0:0:0:0:0:1` 自动归一化为 `127.0.0.1`；IPv4-mapped IPv6（`::ffff:203.0.113.10`）自动提取为 `203.0.113.10`。
3. **条目格式校验**：
   - 支持严格 IPv4 单地址（如 `203.0.113.10`，每段 `0–255` 且不允许前导零）或标准 CIDR（前缀 `/0` 至 `/32`，如 `198.51.100.0/24`）。
   - 多条规则支持换行、英文逗号或分号分隔，自动去重。
4. **Fail-Closed 语义**：
   - 白名单**为空**：允许所有来源 IP。
   - 白名单**非空**：客户端 IP 无法解析或未命中任何条目时，一律返回 `HTTP 403`（`权限不足: 来源 IP 不在白名单内`）。

---

### 5.3 账户范围与通配符规则

1. **账户 ID 提取位置**：网关自动从以下查询参数及路径段提取目标账户 ID（查询参数支持英文逗号分隔多个 ID）：
   - 查询参数：`accountId`、`account_id`、`tradeAccountId`、`trade_account_id`、`fromAccountId`、`toAccountId`（大小写不敏感）；当路径命中 `/coreApi/account` 或 `/trade/account`（不含 `accountGroup`）时，同样提取查询参数 `id` 与 `ids`（支持英文逗号分隔）。
   - 路径段：`/coreApi/account/{id}`、`/trade/account/{id}`（正整数，最长 19 位 `Long`）。
2. **优先级与拦截规则**：
   - **排除列表最高优先**：只要提取到的任一账户 ID 命中 `excludedAccountIds`，立即拒绝（`403 权限不足: 账户已被排除: <id>`）。
   - **允许列表强制生效条件**：当密钥类型为 `TRADING`，或 Manager Key 开启 `restrictSpecificAccounts = true`，且 `allowedAccountIds` 非空时，任一目标账户 ID 不在 `allowedAccountIds` 内即拒绝（`403 权限不足: 账户不在允许列表中: <id>`）。
3. **账户组 / 品种组通配符表达式**：
   - 支持 `*` 通配匹配与 `!` 排除项，例如 `Real/*, !Real/VIP/*`、`Forex/*, Metals/*`。
   - 不支持连续排除符 `!!`，且排除符 `!` 后不能为空；最大长度 512 字符。
   - Trading Key 的 `defaultAccountGroup` 必须为具体活跃账户组路径（`Demo/...`、`Real/...`、`Contest/...`、`Prop/...`），禁止通配符。

---

### 5.4 Webhook 回调与 HMAC-SHA256 验签示例

在 CRM 点击 **测试 Webhook**（`POST /api/blade-system/manager-api-key/test-webhook`）或接收平台 Webhook 推送时，`ApiKeyWebhookDispatcher` 会执行严格的 SSRF 防护与请求签名：

- **SSRF 防护**：仅允许公网 `https://` 或 `http://`（禁用重定向、超时 5 秒），并在 DNS 解析阶段拒绝回环（`127.0.0.0/8`、`::1`）、私网（`10/8`、`172.16/12`、`192.168/16`、`fc00::/7`）、链路本地（`169.254/16`、`fe80::/10`）、CGNAT（`100.64/10`）及保留网段。
- **回调请求头**：
  - `Content-Type: application/json; charset=UTF-8`
  - `User-Agent: LEX-Webhook-Dispatcher/1.0`
  - `X-LEX-Event`: 事件名（测试事件为 `apikey.webhook.test`）
  - `X-LEX-Timestamp`: Unix 秒级时间戳字符串（如 `1735464000`）
  - `X-LEX-Signature`: `sha256=<64位小写十六进制HMAC>`
- **测试事件 Payload 结构**：
  ```json
  {
    "event": "apikey.webhook.test",
    "timestamp": "1735464000",
    "data": {
      "keyId": "1890000000000000001",
      "tenantId": "000000",
      "name": "chatgpt-ops-agent",
      "keyType": "MANAGER"
    }
  }
  ```
- **签名算法（无明文存储设计）**：
  1. 计算签名密钥：`signingKey = SHA256_HEX(rawApiKey)`（小写 64 位十六进制，与服务端存储的 `secretHash` 完全一致）。
  2. 拼接待签名原文：`signedPayload = f"{timestamp}.{rawRequestBody}"`（必须使用原始 UTF-8 请求体字节串，不要先 JSON 反序列化再重排）。
  3. 计算签名：`expected = "sha256=" + HMAC_SHA256_HEX(key=signingKey, msg=signedPayload)`。
  4. 校验时间戳防重放（例如允许 ±300 秒偏差），并使用常量时间比较函数核对签名。

#### Python 验签示例

```python
import hashlib
import hmac
import time


def verify_lex_webhook(raw_body: bytes, timestamp: str, signature_header: str, raw_api_key: str, max_skew_seconds: int = 300) -> bool:
    if not timestamp or not signature_header or not signature_header.startswith("sha256="):
        return False
    try:
        ts_int = int(timestamp)
    except ValueError:
        return False
    if abs(int(time.time()) - ts_int) > max_skew_seconds:
        return False

    # 服务端以 API Key 的 SHA-256 十六进制摘要作为 HMAC 密钥，避免存储明文密钥
    secret_hash = hashlib.sha256(raw_api_key.encode("utf-8")).hexdigest()
    signing_input = f"{timestamp}.".encode("utf-8") + raw_body
    expected = "sha256=" + hmac.new(secret_hash.encode("utf-8"), signing_input, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature_header.strip())
```

#### Node.js 验签示例

```javascript
const crypto = require('crypto')

function verifyLexWebhook(rawBodyBuffer, timestamp, signatureHeader, rawApiKey, maxSkewSeconds = 300) {
  if (!timestamp || !signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return false
  }
  const ts = Number(timestamp)
  if (!Number.isInteger(ts) || Math.abs(Math.floor(Date.now() / 1000) - ts) > maxSkewSeconds) {
    return false
  }
  const secretHash = crypto.createHash('sha256').update(rawApiKey, 'utf8').digest('hex')
  const signingInput = Buffer.concat([Buffer.from(`${timestamp}.`, 'utf8'), rawBodyBuffer])
  const expected = 'sha256=' + crypto.createHmac('sha256', secretHash).update(signingInput).digest('hex')

  const expectedBuf = Buffer.from(expected, 'utf8')
  const actualBuf = Buffer.from(signatureHeader.trim(), 'utf8')
  return expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf)
}
```

---

### 5.5 错误码与排障说明

网关对 API Key 鉴权与授权失败统一返回标准 JSON 错误结构（`{"code": <httpStatus>, "msg": "<reason>", "data": null}`）：

| HTTP 状态码 | 响应示例 | 触发原因 | 处理建议 |
| --- | --- | --- | --- |
| `401 Unauthorized` | `{"code":401,"msg":"无效的 API Key","data":null}` | 缺少密钥（如访问 `/agent/v1/whoami`）、密钥前缀非 `lex_mk_`/`lex_tk_`、密钥已被删除或已重置 | 检查 `X-API-Key` 或 `Authorization: Bearer` 头；若已重置密钥，请更新客户端环境变量 |
| `403 Forbidden` | `{"code":403,"msg":"权限不足: API Key 已禁用","data":null}` | 密钥状态为 `DISABLED` | 在 CRM `/settings/api-keys` 重新启用该密钥 |
| `403 Forbidden` | `{"code":403,"msg":"权限不足: 来源 IP 不在白名单内","data":null}` | 调用方真实 IP 未匹配配置的 IPv4/CIDR 白名单，或 IP 无法解析 | 核对出口公网 IP 及反代 `X-Forwarded-For`/`X-Real-IP` 配置，并更新白名单 |
| `403 Forbidden` | `{"code":403,"msg":"权限不足: 禁止通过 API Key 访问密钥管理或内部接口","data":null}` | 尝试通过 API Key 访问 `/manager-api-key/**` 或 `/internal/**` | 密钥管理仅限管理员登录态在 CRM 操作，不可通过 API Key 自调 |
| `403 Forbidden` | `{"code":403,"msg":"权限不足: 缺少模块权限: <module>","data":null}` | Manager Key 未授予目标模块权限 | 在 CRM 编辑密钥并勾选对应模块的 `查看` 或 `编辑` 权限 |
| `403 Forbidden` | `{"code":403,"msg":"权限不足: 缺少编辑权限: <module>","data":null}` | Manager Key 仅有 `VIEW` 权限却调用了 `POST`/`PUT`/`DELETE`/`PATCH` | 确认是否真的需要写权限；如需修改请勾选该模块 `编辑` |
| `403 Forbidden` | `{"code":403,"msg":"权限不足: 只读模块禁止写操作: <module>","data":null}` | 对 8 个只读模块（如 `funding`、`security`）发起写请求 | 只读模块仅支持 `GET`/`HEAD` 查询 |
| `403 Forbidden` | `{"code":403,"msg":"权限不足: 未开启允许执行交易请求","data":null}` | `allowTradeRequest=false` 时调用下单/撤单/改单/平仓接口 | 如确需交易执行，在 CRM 勾选「允许执行交易请求」 |
| `403 Forbidden` | `{"code":403,"msg":"权限不足: Trading API Key 无权访问管理接口","data":null}` | 使用 `lex_tk_*` 调用客户、出入金、系统配置等管理接口 | 改用对应权限的 Manager API Key（`lex_mk_*`） |
| `403 Forbidden` | `{"code":403,"msg":"权限不足: 交易指令未授权: <INST>","data":null}` | Trading Key 未勾选目标交易指令或未配置 `orderTypes` | 检查 `tradeInstructions`、`orderTypes` 及请求头 `X-Trade-Instruction` / `X-Order-Type` |
| `403 Forbidden` | `{"code":403,"msg":"权限不足: 账户已被排除: <id>","data":null}` | 请求目标账户 ID 在 `excludedAccountIds` 中 | 排除列表优先级最高，请核对目标账户或调整排除配置 |
| `403 Forbidden` | `{"code":403,"msg":"权限不足: 账户不在允许列表中: <id>","data":null}` | Trading Key 或启用了 `restrictSpecificAccounts` 的 Manager Key 访问了未授权账户 | 将目标账户 ID 加入 `allowedAccountIds` |
| `403 Forbidden` | `{"code":403,"msg":"权限不足: 未授权的接口路径","data":null}` | 请求路径未在 18 模块白名单映射表中 | 确认接口路径与网关服务前缀拼写是否正确（参考 [openapi-agent-v1.json](./openapi-agent-v1.json)） |
