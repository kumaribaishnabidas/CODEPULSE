import hashlib
import secrets
from collections import defaultdict, deque
from math import ceil
from threading import Lock
from time import monotonic

from fastapi import HTTPException, Request
from redis import Redis

from .config import settings


class InMemoryRateLimiter:
    """Thread-safe, per-process sliding-window limiter used without Redis."""

    def __init__(self):
        self._events: dict[tuple[str, str], deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str, limit: int, window_seconds: int) -> int | None:
        now = monotonic()
        bucket_key = (key, str(window_seconds))
        cutoff = now - window_seconds
        with self._lock:
            events = self._events[bucket_key]
            while events and events[0] <= cutoff:
                events.popleft()
            if len(events) >= limit:
                return max(1, int(window_seconds - (now - events[0])))
            events.append(now)
            while len(self._events) > 10_000:
                self._events.pop(next(iter(self._events)))
            return None

    def clear(self) -> None:
        with self._lock:
            self._events.clear()


class RedisRateLimiter:
    """Atomic shared sliding-window limiter backed by Redis sorted sets."""

    _SCRIPT = """
local time = redis.call('TIME')
local now = (tonumber(time[1]) * 1000) + math.floor(tonumber(time[2]) / 1000)
local window_ms = tonumber(ARGV[2])
local cutoff = now - window_ms
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', cutoff)
local count = redis.call('ZCARD', KEYS[1])
if count >= tonumber(ARGV[1]) then
    local oldest = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
    local retry_ms = tonumber(oldest[2]) + window_ms - now
    redis.call('PEXPIRE', KEYS[1], window_ms)
    return math.max(1, math.ceil(retry_ms / 1000))
end
redis.call('ZADD', KEYS[1], now, ARGV[3])
redis.call('PEXPIRE', KEYS[1], window_ms)
return 0
"""

    def __init__(self, client: Redis):
        self.client = client

    def check(self, key: str, limit: int, window_seconds: int) -> int | None:
        # Hash the action/IP tuple so raw client addresses are not stored in Redis keys.
        digest = hashlib.sha256(key.encode("utf-8")).hexdigest()
        result = self.client.eval(
            self._SCRIPT,
            1,
            f"codepulse:rate-limit:{digest}:{window_seconds}",
            limit,
            window_seconds * 1000,
            secrets.token_urlsafe(18),
        )
        retry_after = int(result)
        return retry_after if retry_after > 0 else None


auth_rate_limiter = InMemoryRateLimiter()
_redis_client: Redis | None = None
_redis_lock = Lock()


def _configured_limiter():
    global _redis_client
    if not settings.redis_url:
        return auth_rate_limiter
    with _redis_lock:
        if _redis_client is None:
            _redis_client = Redis.from_url(
                settings.redis_url,
                socket_connect_timeout=2,
                socket_timeout=2,
                health_check_interval=30,
            )
        return RedisRateLimiter(_redis_client)


def rate_limit_auth_endpoint(action: str, limit: int, window_seconds: int):
    def dependency(request: Request) -> None:
        host = request.client.host if request.client else "unknown"
        try:
            retry_after = _configured_limiter().check(
                f"{action}:{host}", limit, window_seconds
            )
        except Exception as exc:
            if settings.redis_url:
                # Never silently fall back to per-process counters when shared
                # enforcement was explicitly configured; that would weaken policy.
                raise HTTPException(
                    503,
                    "Rate limiting is temporarily unavailable. Please retry shortly.",
                    headers={"Retry-After": "5"},
                ) from exc
            raise
        if retry_after is not None:
            raise HTTPException(
                status_code=429,
                detail="Too many authentication attempts. Please try again later.",
                headers={"Retry-After": str(retry_after)},
            )

    return dependency
