from collections import defaultdict, deque
from threading import Lock
from time import monotonic

from fastapi import HTTPException, Request


class InMemoryRateLimiter:
    """Thread-safe, per-process sliding-window limiter for sensitive endpoints."""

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
            # Bound memory if clients generate many distinct source keys.
            if len(self._events) > 10_000:
                expired = [item for item, values in self._events.items() if not values or values[-1] <= cutoff]
                for item in expired:
                    self._events.pop(item, None)
            return None

    def clear(self) -> None:
        with self._lock:
            self._events.clear()


auth_rate_limiter = InMemoryRateLimiter()


def rate_limit_auth_endpoint(action: str, limit: int, window_seconds: int):
    def dependency(request: Request) -> None:
        host = request.client.host if request.client else "unknown"
        retry_after = auth_rate_limiter.check(f"{action}:{host}", limit, window_seconds)
        if retry_after is not None:
            raise HTTPException(
                status_code=429,
                detail="Too many authentication attempts. Please try again later.",
                headers={"Retry-After": str(retry_after)},
            )

    return dependency
