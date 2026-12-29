# LEX 测试指南

从仓库根目录执行命令。只有集成、模糊与压力测试需要运行中的测试服务。执行会产生外部请求的用例前，先核对隔离环境、测试账户和数据范围。

## 本地检查

| 范围 | 命令 | 说明 |
| --- | --- | --- |
| 共享图表和报价 | `node --test tests/*.test.mjs` | 使用 Node 24，覆盖 K 线、行情、时段和转账预览 |
| Java | `make test` | 根 Maven 工程。首次构建先执行 `make all` |
| Java 集成 | `make test-integration` | [临时依赖脚本](with-test-services.sh) 需要 Docker |
| Python | `python -m pytest tests/unit -v` | [配置](unit/config/)与[工具](unit/utils/)的单元测试 |
| Flutter | 在 [lex-app](../lex-app/README.md) 运行 `flutter test` | 原生应用有独立测试目录 |
| 文档 | `python3 docs/check-docs.py` | 检查本地链接、服务端口和数据库字段参考 |

使用 Python 3.12 创建隔离环境，依赖见 [requirements.txt](requirements.txt)。

```sh
python3.12 -m venv /tmp/lex-tests
source /tmp/lex-tests/bin/activate
python -m pip install -r tests/requirements.txt
python -m pytest tests/unit -v
```

## 集成环境

[配置加载器](config.py) 读取环境变量和本地 `.env`，键名可查[环境模板](../.env.example)。认证夹具需要验证码、Redis 和隔离的测试身份。不要将认证头、账号或密钥写入报告。

| 变量 | 配置差异 |
| --- | --- |
| `LEX_GATEWAY_URL` | 代码默认 `http://localhost:8000`。开发 Compose 从宿主机访问通常为 `http://127.0.0.1:18080` |
| `LEX_AUTH_DIRECT_URL` | 默认 `http://localhost:8100`，用于直连认证服务 |
| `LEX_WS_URL` | 默认 `ws://localhost:19109/websocketServer` |
| `LEX_REDIS_HOST`、`LEX_REDIS_PORT`、`LEX_REDIS_DB` | 与验证码写入的 Redis 实例和库保持一致 |
| `LEX_CLIENT_ID`、`LEX_CLIENT_SECRET`、`LEX_BASIC_AUTH` | 前两个是代码保留的客户端变量，后者可覆盖组合认证头 |

```sh
export LEX_GATEWAY_URL=http://127.0.0.1:18080
pytest tests/integration/blade -v
pytest tests/integration/trade -v
pytest tests/integration -m ws
```

## 模糊和压力测试

[Hypothesis 配置](fuzz/conftest.py) 显式加载 `ci`，每个属性默认最多 50 个样例。文件还注册了 `dev` 和 `exhaustive`。不要仅凭环境变量认定运行档位已切换。

```sh
pytest tests/fuzz -v
locust -f tests/stress/locustfile.py --host "$LEX_GATEWAY_URL"
```

Locust 启动后在本地 8089 端口选择已批准的并发和时长。IM 双实例压测另见 [IM 验收步骤](../docs/im-manager-design.md)。单元测试通过不能替代容量或外部通道验收。

## Marker 定义

| Marker | 层 | 说明 |
|---|---|---|
| `unit` | unit/ | 纯内存单元测试，不依赖外部服务 |
| `integration` | integration/ | 需要 Docker Compose 环境 |
| `fuzz` | fuzz/ | Hypothesis 模糊测试 |
| `auth` | integration | 认证授权（验证码、登录） |
| `system` | integration | blade-system 系统服务 |
| `crm` | integration | trade-crm 客户管理 |
| `payment` | integration | trade-payment 入金出金 |
| `core` | integration | trade-core 账户/订单/品种 |
| `market` | integration | trade-market 行情数据 |
| `social` | integration | trade-social 社交跟单 |
| `operation` | integration | trade-operation 运营报表 |
| `agent` | integration | trade-agent 代理商 |
| `activity` | integration | trade-activity 活动促销 |
| `message` | integration | blade-message 消息通知 |
| `email` | integration | blade-email 邮件服务 |
| `ws` | integration | WebSocket 连接 |
| `slow` | 通用 | 执行时间较长 |

---

## 可用 Fixtures

| Fixture | Scope | 说明 |
|---|---|---|
| `captcha_pair` | function | `(captcha_key, captcha_code)` 每次新鲜验证码 |
| `access_token` | session | OAuth2 `access_token` 字符串 |
| `auth_headers` | session | 预填鉴权头（`Blade-Auth` + `Authorization`） |
| `client` | session | `LEXSession` 实例，预注入鉴权头 + GET 网络错误重试 |
| `mock_response` | function | unit/ 用 mock 响应（200 + code=200） |
| `mock_fail_response` | function | unit/ 用 mock 失败响应（code=400） |
| `mock_page_response` | function | unit/ 用 mock 分页响应 |
| `access_token_or_skip` | session | fuzz/ 用，无 token 时自动 skip |

---

## 新增测试

### 单元测试

```python
# tests/unit/utils/test_my_util.py
import pytest
from tests.utils.assertions import assert_blade_ok

pytestmark = pytest.mark.unit

class TestMyUtil:
    def test_something(self, mock_response):
        result = assert_blade_ok(mock_response.json())
        assert result is not None
```

集成测试使用 [conftest.py](conftest.py) 的身份夹具和[已有业务示例](integration/trade/test_trade_core.py)，按 [pytest.ini](../pytest.ini) 选择实际注册的标记。只对已确认幂等的请求使用重试。
