"""Quota Panel — aggregated AI-provider quota backend for Hermes Desktop. / 聚合余量面板后端.

One route serves three providers' live quotas: Kimi for Coding, Codex (ChatGPT
OAuth) and DeepSeek balance. Mounted at /api/plugins/quota-panel/.

一个路由解决三家余量：
  GET /quotas -> Kimi for Coding + Codex(ChatGPT OAuth) + DeepSeek 的实时余量。

安全说明：
- KIMI_API_KEY / DEEPSEEK_API_KEY 从进程环境读取，缺失时回退解析 ~/.hermes/.env；
  密钥只用于出站请求头，绝不出现在返回值里。
- Codex 使用 ~/.codex/auth.json 里的 ChatGPT OAuth access_token 做只读查询；
  令牌同样只用于出站请求头，不返回、不记录。
- 每家独立 try/except，一家挂了不影响另外两家。
- 20 秒内存缓存，避免前端轮询放大成对上游的轰炸。
"""

from __future__ import annotations

import json
import logging
import os
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Optional

from fastapi import APIRouter

log = logging.getLogger(__name__)

router = APIRouter()

_CACHE_TTL = 20.0
_HTTP_TIMEOUT = 8
_cache: dict[str, Any] = {"t": 0.0, "data": None}


# ---------------------------------------------------------------------------
# helpers

def _env_or_dotfile(key: str) -> str:
    """进程环境优先；网关没把 .env 注进来时回退手解析 ~/.hermes/.env。"""
    value = os.environ.get(key, "").strip()
    if value:
        return value
    dotenv = Path.home() / ".hermes" / ".env"
    try:
        for line in dotenv.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line.startswith(key + "="):
                return line.split("=", 1)[1].strip().strip('"').strip("'")
    except Exception:
        pass
    return ""


def _get_json(url: str, headers: dict[str, str]) -> Any:
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=_HTTP_TIMEOUT) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _to_int(value: Any, default: int = 0) -> int:
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


# ---------------------------------------------------------------------------
# providers

def _kimi() -> dict[str, Any]:
    key = _env_or_dotfile("KIMI_API_KEY")
    base = _env_or_dotfile("KIMI_BASE_URL") or "https://api.kimi.com/coding/v1"
    if not key:
        return {"ok": False, "error": "未配置 KIMI_API_KEY"}

    data = _get_json(base.rstrip("/") + "/usages", {"Authorization": f"Bearer {key}"})

    usage = data.get("usage") or {}
    user = data.get("user") or {}
    membership = (user.get("membership") or {}).get("level", "")

    windows = []
    for item in data.get("limits") or []:
        window = item.get("window") or {}
        detail = item.get("detail") or {}
        duration = _to_int(window.get("duration"))
        minutes = duration if window.get("timeUnit") == "TIME_UNIT_MINUTE" else duration // 60
        windows.append({
            "minutes": minutes,
            "limit": _to_int(detail.get("limit")),
            "used": _to_int(detail.get("used")),
            "remaining": _to_int(detail.get("remaining")),
            "reset_at": detail.get("resetTime"),
        })

    return {
        "ok": True,
        "membership": membership,
        "weekly": {
            "limit": _to_int(usage.get("limit")),
            "used": _to_int(usage.get("used")),
            "remaining": _to_int(usage.get("remaining")),
            "reset_at": usage.get("resetTime"),
        },
        "windows": windows,
        "parallel_limit": _to_int((data.get("parallel") or {}).get("limit")),
    }


def _codex_window(window: Optional[dict[str, Any]]) -> Optional[dict[str, Any]]:
    if not window:
        return None
    return {
        "used_percent": _to_int(window.get("used_percent")),
        "window_seconds": _to_int(window.get("limit_window_seconds")),
        "reset_at": window.get("reset_at"),
    }


def _codex() -> dict[str, Any]:
    auth_path = Path.home() / ".codex" / "auth.json"
    if not auth_path.exists():
        return {"ok": False, "error": "未找到 ~/.codex/auth.json（Codex 未登录）"}

    try:
        auth = json.loads(auth_path.read_text(encoding="utf-8"))
    except Exception as exc:
        return {"ok": False, "error": f"auth.json 解析失败: {exc}"}

    tokens = auth.get("tokens") or {}
    access_token = tokens.get("access_token")
    account_id = tokens.get("account_id") or ""
    if not access_token:
        return {"ok": False, "error": "auth.json 缺少 access_token，请打开 Codex 重新登录"}

    data = _get_json(
        "https://chatgpt.com/backend-api/wham/usage",
        {
            "Authorization": f"Bearer {access_token}",
            "ChatGPT-Account-Id": account_id,
            "User-Agent": "codex_cli_rs/0.0.0",
            "originator": "codex_cli_rs",
        },
    )

    rate_limit = data.get("rate_limit") or {}
    credits = data.get("credits") or {}

    extra = []
    for item in data.get("additional_rate_limits") or []:
        item_rl = item.get("rate_limit") or {}
        extra.append({
            "name": item.get("limit_name", ""),
            "primary": _codex_window(item_rl.get("primary_window")),
        })

    return {
        "ok": True,
        "plan": data.get("plan_type", ""),
        "limit_reached": bool(rate_limit.get("limit_reached")),
        "primary": _codex_window(rate_limit.get("primary_window")),
        "secondary": _codex_window(rate_limit.get("secondary_window")),
        "extra": extra,
        "credits": {
            "has_credits": bool(credits.get("has_credits")),
            "balance": str(credits.get("balance", "0")),
        },
    }


def _deepseek() -> dict[str, Any]:
    key = _env_or_dotfile("DEEPSEEK_API_KEY")
    base = _env_or_dotfile("DEEPSEEK_BASE_URL") or "https://api.deepseek.com"
    if not key:
        return {"ok": False, "error": "未配置 DEEPSEEK_API_KEY"}

    data = _get_json(base.rstrip("/") + "/user/balance", {"Authorization": f"Bearer {key}"})

    infos = data.get("balance_infos") or []
    balance = infos[0] if infos else {}
    return {
        "ok": True,
        "available": bool(data.get("is_available")),
        "currency": balance.get("currency", "CNY"),
        "total": balance.get("total_balance", "0"),
        "granted": balance.get("granted_balance", "0"),
        "topped_up": balance.get("topped_up_balance", "0"),
    }


# ---------------------------------------------------------------------------
# routes

_PROVIDERS = (("kimi", _kimi), ("codex", _codex), ("deepseek", _deepseek))


@router.get("/quotas")
def quotas() -> dict[str, Any]:
    now = time.time()
    cached = _cache.get("data")
    if cached is not None and now - _cache["t"] < _CACHE_TTL:
        return cached

    out: dict[str, Any] = {"fetched_at": now}
    for name, fn in _PROVIDERS:
        try:
            out[name] = fn()
        except urllib.error.HTTPError as exc:
            log.warning("quota-panel: %s HTTP %s", name, exc.code)
            hint = {401: "（凭证过期，请重新登录对应客户端）", 403: "（无权限）"}.get(exc.code, "")
            out[name] = {"ok": False, "error": f"HTTP {exc.code}{hint}"}
        except Exception as exc:  # noqa: BLE001 — 一家失败不拖垮整板
            log.warning("quota-panel: %s failed: %s", name, exc)
            out[name] = {"ok": False, "error": str(exc)[:150]}

    _cache["t"] = now
    _cache["data"] = out
    return out
