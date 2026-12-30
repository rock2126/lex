"""
网关与公开接口安全边界回归测试（无侵入、只读探测）。

覆盖 Round 2 审计发现并修复的高危边界：
  - Actuator 端点不得经网关无鉴权暴露
  - 内部/Feign 接口（含 `;a=1` Matrix 参数变形）必须被网关 403/400 拦截，不得绕过
  - 遗留调试接口 `/trade-core/coreApi/public/test/timeConvert` 不得公开返回资金流水
  - `/blade-auth/oauth/clear-cache` 不得无鉴权执行全局清缓存
  - `/trade-crm/crmClient/public/param/{code}` 短参数不得触发 HTTP 500 越界异常
"""
import pytest

from tests.config import GATEWAY_URL, HTTP_TIMEOUT
from tests.utils.http_client import LEXSession

pytestmark = [pytest.mark.auth, pytest.mark.integration]


def _client() -> LEXSession:
    return LEXSession(base_url=GATEWAY_URL, timeout=HTTP_TIMEOUT)


class TestGatewaySecurityBoundaries:
    """网关外部访问边界与内部路由隔离回归测试。"""

    @pytest.mark.parametrize(
        "path",
        [
            "/actuator",
            "/actuator/env",
            "/blade-system/actuator/env",
            "/trade-core/actuator/env",
            "/trade-core/actuator/serviceregistry",
        ],
    )
    def test_actuator_blocked_externally(self, path):
        """Actuator 敏感/管理端点不得经网关无鉴权对外返回 200。"""
        with _client() as sess:
            resp = sess.get(path)
        assert resp.status_code in (401, 403, 404), (
            f"Actuator 端点疑似经网关泄露: GET {path} -> HTTP {resp.status_code}: {resp.text[:200]}"
        )

    @pytest.mark.parametrize(
        "path",
        [
            "/blade-system/internal/manager-api-key/resolve?secretHash=abc",
            "/blade-system/internal;a=1/manager-api-key/resolve?secretHash=abc",
            "/blade-system/internal/manager-api-key;a=1/resolve?secretHash=abc",
            "/trade-agent/agent/getUserInfo/1",
            "/trade-agent/agent/getUserInfo;a=1/1",
            "/trade-crm/crmFeign/client/getClientInfo?clientId=1",
            "/trade-market/tradeMarket/hedge/symbols",
        ],
    )
    def test_internal_and_feign_get_blocked(self, path):
        """内部与 Feign 接口（含 Matrix 参数变形）必须被网关直接 403/400 封锁，不得绕过进入鉴权或业务。"""
        with _client() as sess:
            resp = sess.get(path)
        assert resp.status_code in (400, 403), (
            f"内部/Feign 接口未被网关拦截: GET {path} -> HTTP {resp.status_code}: {resp.text[:200]}"
        )

    def test_internal_price_send_post_blocked(self):
        """trade-websocket 内部行情推送接口必须被网关 403 封锁。"""
        with _client() as sess:
            resp = sess.post("/trade-websocket/priceSend/price", json={})
        assert resp.status_code in (400, 403), (
            f"priceSend 未被网关拦截: HTTP {resp.status_code}: {resp.text[:200]}"
        )

    def test_public_debug_time_convert_not_exposed(self):
        """遗留调试接口 /trade-core/coreApi/public/test/timeConvert 不得公开返回 200。"""
        with _client() as sess:
            resp = sess.get("/trade-core/coreApi/public/test/timeConvert", params={"moneyRecordsId": 1})
        assert resp.status_code in (401, 403, 404), (
            f"遗留公开调试接口仍可访问: HTTP {resp.status_code}: {resp.text[:200]}"
        )

    def test_oauth_clear_cache_requires_auth(self):
        """GET /blade-auth/oauth/clear-cache 无 token 不得返回 200。"""
        with _client() as sess:
            resp = sess.get("/blade-auth/oauth/clear-cache")
        assert resp.status_code in (401, 403, 404, 405), (
            f"oauth/clear-cache 未鉴权即放行: HTTP {resp.status_code}: {resp.text[:200]}"
        )

    @pytest.mark.parametrize("code", ["a", "ab", "test"])
    def test_crm_public_param_short_code_no_500(self, code):
        """GET /trade-crm/crmClient/public/param/{code} 传短于 5 字符参数不得触发 500。"""
        with _client() as sess:
            resp = sess.get(f"/trade-crm/crmClient/public/param/{code}")
        assert resp.status_code != 500, (
            f"短参数触发 HTTP 500 (code={code!r}): {resp.text[:200]}"
        )
        assert "begin 0, end 5" not in resp.text, (
            f"响应包含 StringIndexOutOfBoundsException 信息: {resp.text[:200]}"
        )
