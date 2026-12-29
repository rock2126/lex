"""
测试配置。所有值均可通过环境变量覆盖，支持本地 .env 文件（需安装 python-dotenv）。
优先级: 环境变量 > .env 文件 > 代码默认值

可用的环境变量名见 .env.example。
"""
import os

# 自动加载项目根目录下的 .env 文件（若存在）
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass  # python-dotenv 未安装时跳过，使用默认值即可

# ── 网关 & 服务直连 ──────────────────────────────────────────
GATEWAY_URL = os.getenv("LEX_GATEWAY_URL", "http://localhost:8000")
AUTH_DIRECT_URL = os.getenv("LEX_AUTH_DIRECT_URL", "http://localhost:8100")

# ── OAuth2 客户端 ─────────────────────────────────────────────
CLIENT_ID = os.getenv("LEX_CLIENT_ID", "trade-pc-manager")
CLIENT_SECRET = os.getenv("LEX_CLIENT_SECRET", "trade-pc-manager-secret")
# Base64("trade-pc-manager:trade-pc-manager-secret")
BASIC_AUTH = os.getenv(
    "LEX_BASIC_AUTH",
    "Basic dHJhZGUtcGMtbWFuYWdlcjp0cmFkZS1wYy1tYW5hZ2VyLXNlY3JldA==",
)

# ── 管理员账户 ────────────────────────────────────────────────
ADMIN_USERNAME = os.getenv("LEX_ADMIN_USERNAME", "admin")
ADMIN_PASSWORD_MD5 = os.getenv(
    "LEX_ADMIN_PASSWORD_MD5",
    "4e71002969fcd46813b869e931aedf4b",  # md5("Aa123456.")
)
TENANT_ID = os.getenv("LEX_TENANT_ID", "000000")

# ── Redis ─────────────────────────────────────────────────────
REDIS_HOST = os.getenv("LEX_REDIS_HOST", "localhost")
REDIS_PORT = int(os.getenv("LEX_REDIS_PORT", "6379"))
REDIS_PASSWORD = os.getenv("LEX_REDIS_PASSWORD", "blade")
REDIS_DB = int(os.getenv("LEX_REDIS_DB", "0"))
CAPTCHA_KEY_PREFIX = "blade:auth::blade:captcha:"

# ── WebSocket ─────────────────────────────────────────────────
WS_URL = os.getenv("LEX_WS_URL", "ws://localhost:19109/websocketServer")

# ── 超时（秒） ────────────────────────────────────────────────
HTTP_TIMEOUT = int(os.getenv("LEX_HTTP_TIMEOUT", "10"))
WS_TIMEOUT = int(os.getenv("LEX_WS_TIMEOUT", "5"))
WS_TIMEOUT = 5
