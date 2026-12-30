"""Request body and rate limits, enforced before routing.

Rate counters live in this process. With several workers or instances each one
counts separately; put a shared limiter at the proxy before scaling out.
"""

from __future__ import annotations

import time
from collections import deque
from threading import Lock

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.errors import api_error

UPLOAD_LIMIT_BYTES = 3_200_000
_WINDOW_SECONDS = 60.0
_MAX_TRACKED = 10_000

# (method, path suffix) -> (bucket, requests per minute per client)
_RULES: tuple[tuple[str, str, str, int], ...] = (
    # Tapped interview answers use no AI. Typed messages also count in CHAT_AI_BUCKET.
    ("POST", "/stark/chat", "chat", 150),
    ("POST", "/stark/generate", "ai", 12),
    ("POST", "/profiles", "profile_create", 10),
    ("POST", "/assisted/sessions", "assisted_create", 10),
    ("POST", "/documents/validate-upload", "upload", 20),
)
# Checked by the chat route, which can see whether a message may reach the AI.
CHAT_AI_BUCKET = ("chat_ai", 30)
_PRIVATE_BUCKET = ("private", 120)


class RateLimiter:
    def __init__(self) -> None:
        self._hits: dict[tuple[str, str], deque[float]] = {}
        self._lock = Lock()

    def retry_after(self, client: str, bucket: str, limit: int, now: float | None = None) -> int:
        """Record a hit. Returns 0 when allowed, else seconds to wait."""
        now = time.monotonic() if now is None else now
        with self._lock:
            if len(self._hits) >= _MAX_TRACKED:
                self._hits = {k: q for k, q in self._hits.items() if q and now - q[-1] < _WINDOW_SECONDS}
            hits = self._hits.setdefault((client, bucket), deque())
            while hits and now - hits[0] >= _WINDOW_SECONDS:
                hits.popleft()
            if len(hits) >= limit:
                return max(1, int(_WINDOW_SECONDS - (now - hits[0])) + 1)
            hits.append(now)
            return 0


def rate_limited(wait: int) -> JSONResponse:
    response = api_error(429, "rate_limited", "Too many requests. Please wait and try again.")
    response.headers["Retry-After"] = str(wait)
    return response


def _bucket(method: str, path: str) -> tuple[str, int] | None:
    for rule_method, suffix, bucket, limit in _RULES:
        if method == rule_method and path.rstrip("/").endswith(suffix):
            return bucket, limit
    # Slow down guessing of profile and assisted-session tokens.
    if "/profiles/" in path or "/assisted/sessions/" in path:
        return _PRIVATE_BUCKET
    return None


class RequestLimitsMiddleware:
    def __init__(self, app: ASGIApp, max_body_bytes: int) -> None:
        self.app = app
        self.max_body_bytes = max_body_bytes
        self.limiter = RateLimiter()

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        scope.setdefault("state", {})["limiter"] = self.limiter
        path, method = scope["path"], scope["method"]
        rule = _bucket(method, path)
        if rule:
            client = scope["client"][0] if scope.get("client") else "unknown"
            wait = self.limiter.retry_after(client, *rule)
            if wait:
                await rate_limited(wait)(scope, receive, send)
                return

        if method in {"GET", "HEAD", "OPTIONS"}:
            await self.app(scope, receive, send)
            return

        limit = UPLOAD_LIMIT_BYTES if path.endswith("/documents/validate-upload") else self.max_body_bytes
        too_large = api_error(413, "payload_too_large", "The request is too large.")
        declared = dict(scope["headers"]).get(b"content-length", b"")
        if declared.isdigit() and int(declared) > limit:
            await too_large(scope, receive, send)
            return

        # Count real bytes too: chunked requests carry no Content-Length.
        body = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            body += message.get("body", b"")
            if len(body) > limit:
                await too_large(scope, receive, send)
                return
            if not message.get("more_body"):
                break

        sent = False

        async def replay() -> Message:
            nonlocal sent
            if not sent:
                sent = True
                return {"type": "http.request", "body": bytes(body), "more_body": False}
            return await receive()

        await self.app(scope, replay, send)
