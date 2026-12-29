"""
单元测试：tests/utils/http_client.py（LEXSession）
使用 unittest.mock 模拟网络层，不发出真实请求。
"""
import pytest
from unittest.mock import MagicMock, patch, call

from tests.utils.http_client import LEXSession, ensure_local_no_proxy, is_local_url
from tests.config import GATEWAY_URL

pytestmark = pytest.mark.unit


class TestLEXSessionInit:

    def test_default_base_url(self):
        sess = LEXSession()
        assert sess.base_url == GATEWAY_URL.rstrip("/")

    def test_custom_base_url(self):
        sess = LEXSession(base_url="http://example.com/")
        assert sess.base_url == "http://example.com"

    def test_auth_headers_injected(self):
        headers = {"Blade-Auth": "bearer tok", "Authorization": "Bearer tok"}
        sess = LEXSession(auth_headers=headers)
        for k, v in headers.items():
            assert sess._session.headers[k] == v

    def test_no_auth_headers_ok(self):
        sess = LEXSession(auth_headers=None)
        assert "Blade-Auth" not in sess._session.headers

    @pytest.mark.parametrize(
        "url",
        [
            "http://localhost:8000",
            "http://127.0.0.1:18080",
            "http://[::1]:8000",
            "http://LOCALHOST:8080/api",
        ],
    )
    def test_local_base_url_disables_env_proxy(self, url):
        sess = LEXSession(base_url=url)
        assert is_local_url(url) is True
        assert sess._session.trust_env is False

    @pytest.mark.parametrize(
        "url",
        [
            "http://example.com",
            "https://api.example.com:8443",
            "http://127.0.0.1.example.com",
        ],
    )
    def test_remote_base_url_keeps_env_proxy(self, url):
        sess = LEXSession(base_url=url)
        assert is_local_url(url) is False
        assert sess._session.trust_env is True

    def test_ensure_local_no_proxy_merges_loopback_hosts(self, monkeypatch):
        import os

        monkeypatch.setenv("NO_PROXY", "internal.local")
        monkeypatch.delenv("no_proxy", raising=False)
        ensure_local_no_proxy()
        entries = set(os.environ["NO_PROXY"].split(","))
        assert {"internal.local", "127.0.0.1", "localhost", "::1"}.issubset(entries)
        assert os.environ["no_proxy"] == os.environ["NO_PROXY"]


class TestLEXSessionRequests:

    def _make_mock_resp(self, status=200, json_body=None):
        resp = MagicMock()
        resp.status_code = status
        resp.json.return_value = json_body or {"code": 200, "success": True}
        return resp

    @patch("tests.utils.http_client.requests.Session.request")
    def test_get_calls_request(self, mock_req):
        mock_req.return_value = self._make_mock_resp()
        sess = LEXSession(base_url="http://svc")
        sess.get("/foo/bar")
        mock_req.assert_called_once()
        args, kwargs = mock_req.call_args
        assert args[0] == "GET"
        assert args[1] == "http://svc/foo/bar"

    @patch("tests.utils.http_client.requests.Session.request")
    def test_post_calls_request(self, mock_req):
        mock_req.return_value = self._make_mock_resp()
        sess = LEXSession(base_url="http://svc")
        sess.post("/submit", json={"x": 1})
        mock_req.assert_called_once()
        args, kwargs = mock_req.call_args
        assert args[0] == "POST"

    @patch("tests.utils.http_client.requests.Session.request")
    def test_leading_slash_stripped(self, mock_req):
        mock_req.return_value = self._make_mock_resp()
        sess = LEXSession(base_url="http://svc")
        sess.get("///path")
        _, kwargs = mock_req.call_args
        args = mock_req.call_args[0]
        assert args[1] == "http://svc/path"

    @patch("tests.utils.http_client.time.sleep")
    @patch("tests.utils.http_client.requests.Session.request")
    def test_retries_on_connection_error(self, mock_req, mock_sleep):
        import requests as _req
        mock_req.side_effect = [
            _req.ConnectionError("conn refused"),
            _req.ConnectionError("conn refused"),
            self._make_mock_resp(),
        ]
        sess = LEXSession(base_url="http://svc")
        resp = sess.get("/retry")
        assert mock_req.call_count == 3
        assert mock_sleep.call_count == 2

    @patch("tests.utils.http_client.time.sleep")
    @patch("tests.utils.http_client.requests.Session.request")
    def test_raises_after_max_retries(self, mock_req, mock_sleep):
        import requests as _req
        mock_req.side_effect = _req.ConnectionError("always fails")
        sess = LEXSession(base_url="http://svc")
        with pytest.raises(_req.ConnectionError):
            sess.get("/always-fail")
        assert mock_req.call_count == 3

    @patch("tests.utils.http_client.requests.Session.request")
    def test_default_timeout_applied(self, mock_req):
        mock_req.return_value = self._make_mock_resp()
        sess = LEXSession(base_url="http://svc", timeout=42)
        sess.get("/x")
        _, kwargs = mock_req.call_args
        assert kwargs.get("timeout") == 42


@pytest.mark.parametrize("method", ["post", "put", "delete"])
@patch("tests.utils.http_client.time.sleep")
@patch("tests.utils.http_client.requests.Session.request")
def test_write_timeout_is_returned_without_replaying_request(mock_request, mock_sleep, method):
    import requests

    mock_request.side_effect = requests.ReadTimeout()
    with LEXSession(base_url="http://svc") as session, pytest.raises(requests.ReadTimeout):
        getattr(session, method)("/order")
    mock_request.assert_called_once()
    mock_sleep.assert_not_called()
