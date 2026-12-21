# Caching Layer for Scoring API

import json
import hashlib
from typing import Any, Optional, Dict, List
from datetime import datetime, timedelta
import structlog

from config import get_settings

logger = structlog.get_logger()


class CacheBackend:
    """Abstract cache backend."""

    async def get(self, key: str) -> Optional[Any]:
        raise NotImplementedError

    async def set(self, key: str, value: Any, ttl: int) -> bool:
        raise NotImplementedError

    async def delete(self, key: str) -> bool:
        raise NotImplementedError

    async def exists(self, key: str) -> bool:
        raise NotImplementedError

    async def close(self):
        pass


class MemoryCache(CacheBackend):
    """In-memory cache for development/fallback."""

    def __init__(self):
        self._cache: Dict[str, tuple[Any, float]] = {}  # key -> (value, expiry_timestamp)

    async def get(self, key: str) -> Optional[Any]:
        if key in self._cache:
            value, expiry = self._cache[key]
            if expiry > 0 and datetime.now().timestamp() > expiry:
                del self._cache[key]
                return None
            return value
        return None

    async def set(self, key: str, value: Any, ttl: int) -> bool:
        expiry = datetime.now().timestamp() + ttl if ttl > 0 else 0
        self._cache[key] = (value, expiry)
        return True

    async def delete(self, key: str) -> bool:
        if key in self._cache:
            del self._cache[key]
            return True
        return False

    async def exists(self, key: str) -> bool:
        return key in self._cache


class RedisCache(CacheBackend):
    """Redis cache backend (Upstash compatible)."""

    def __init__(self, redis_url: str):
        self.redis_url = redis_url
        self._client = None

    async def _get_client(self):
        if self._client is None:
            import redis.asyncio as redis
            self._client = redis.from_url(self.redis_url, decode_responses=True)
        return self._client

    async def get(self, key: str) -> Optional[Any]:
        try:
            client = await self._get_client()
            data = await client.get(key)
            if data:
                return json.loads(data)
            return None
        except Exception as e:
            logger.warning("Redis get error", key=key, error=str(e))
            return None

    async def set(self, key: str, value: Any, ttl: int) -> bool:
        try:
            client = await self._get_client()
            data = json.dumps(value, default=str)
            await client.setex(key, ttl, data)
            return True
        except Exception as e:
            logger.warning("Redis set error", key=key, error=str(e))
            return False

    async def delete(self, key: str) -> bool:
        try:
            client = await self._get_client()
            await client.delete(key)
            return True
        except Exception as e:
            logger.warning("Redis delete error", key=key, error=str(e))
            return False

    async def exists(self, key: str) -> bool:
        try:
            client = await self._get_client()
            return await client.exists(key) > 0
        except Exception as e:
            logger.warning("Redis exists error", key=key, error=str(e))
            return False

    async def close(self):
        if self._client:
            await self._client.close()


class SupabaseCache(CacheBackend):
    """Supabase (PostgreSQL) cache for persistent storage."""

    def __init__(self, supabase_url: str, service_key: str):
        self.supabase_url = supabase_url
        self.service_key = service_key
        self._client = None

    async def _get_client(self):
        if self._client is None:
            from supabase import create_client, Client
            self._client: Client = create_client(self.supabase_url, self.service_key)
        return self._client

    def _table(self, cache_type: str) -> str:
        return f"cache_{cache_type}"

    async def get(self, key: str) -> Optional[Any]:
        try:
            # Determine cache type from key prefix
            cache_type = key.split(":")[0] if ":" in key else "general"
            client = await self._get_client()

            result = client.table(self._table(cache_type)).select("value, expires_at").eq("key", key).execute()

            if result.data:
                row = result.data[0]
                expires_at = row.get("expires_at")
                if expires_at and datetime.fromisoformat(expires_at) < datetime.now():
                    await self.delete(key)
                    return None
                return json.loads(row["value"])
            return None
        except Exception as e:
            logger.warning("Supabase cache get error", key=key, error=str(e))
            return None

    async def set(self, key: str, value: Any, ttl: int) -> bool:
        try:
            cache_type = key.split(":")[0] if ":" in key else "general"
            client = await self._get_client()

            expires_at = datetime.now() + timedelta(seconds=ttl) if ttl > 0 else None

            data = {
                "key": key,
                "value": json.dumps(value, default=str),
                "cache_type": cache_type,
                "created_at": datetime.now().isoformat(),
                "expires_at": expires_at.isoformat() if expires_at else None,
            }

            # Upsert
            client.table(self._table(cache_type)).upsert(data).execute()
            return True
        except Exception as e:
            logger.warning("Supabase cache set error", key=key, error=str(e))
            return False

    async def delete(self, key: str) -> bool:
        try:
            cache_type = key.split(":")[0] if ":" in key else "general"
            client = await self._get_client()
            client.table(self._table(cache_type)).delete().eq("key", key).execute()
            return True
        except Exception as e:
            logger.warning("Supabase cache delete error", key=key, error=str(e))
            return False

    async def exists(self, key: str) -> bool:
        try:
            cache_type = key.split(":")[0] if ":" in key else "general"
            client = await self._get_client()
            result = client.table(self._table(cache_type)).select("key", count="exact").eq("key", key).execute()
            return result.count > 0
        except Exception as e:
            logger.warning("Supabase cache exists error", key=key, error=str(e))
            return False


class TieredCache:
    """
    Multi-tier cache: Memory (L1) -> Redis (L2) -> Supabase (L3)
    """

    def __init__(self):
        self.settings = get_settings()
        self.l1 = MemoryCache()
        self.l2: Optional[RedisCache] = None
        self.l3: Optional[SupabaseCache] = None

        if self.settings.REDIS_URL:
            self.l2 = RedisCache(self.settings.REDIS_URL)

        if self.settings.SUPABASE_URL and self.settings.SUPABASE_SERVICE_KEY:
            self.l3 = SupabaseCache(self.settings.SUPABASE_URL, self.settings.SUPABASE_SERVICE_KEY)

    def _make_key(self, prefix: str, *parts) -> str:
        """Create a cache key with prefix and hashed parts."""
        key_data = ":".join(str(p) for p in parts)
        hash_suffix = hashlib.md5(key_data.encode()).hexdigest()[:12]
        return f"{prefix}:{hash_suffix}"

    async def get(self, prefix: str, *parts) -> Optional[Any]:
        key = self._make_key(prefix, *parts)

        # L1: Memory
        value = await self.l1.get(key)
        if value is not None:
            logger.debug("Cache hit L1", key=key)
            return value

        # L2: Redis
        if self.l2:
            value = await self.l2.get(key)
            if value is not None:
                # Promote to L1
                await self.l1.set(key, value, 300)  # 5 min in L1
                logger.debug("Cache hit L2", key=key)
                return value

        # L3: Supabase
        if self.l3:
            value = await self.l3.get(key)
            if value is not None:
                # Promote to L2 and L1
                if self.l2:
                    await self.l2.set(key, value, 3600)
                await self.l1.set(key, value, 300)
                logger.debug("Cache hit L3", key=key)
                return value

        logger.debug("Cache miss", key=key)
        return None

    async def set(self, prefix: str, value: Any, ttl: int, *parts) -> bool:
        key = self._make_key(prefix, *parts)

        # Write to all tiers
        await self.l1.set(key, value, min(ttl, 300))

        if self.l2:
            await self.l2.set(key, value, min(ttl, 86400))

        if self.l3:
            await self.l3.set(key, value, ttl)

        logger.debug("Cache set", key=key, ttl=ttl)
        return True

    async def delete(self, prefix: str, *parts) -> bool:
        key = self._make_key(prefix, *parts)
        await self.l1.delete(key)
        if self.l2:
            await self.l2.delete(key)
        if self.l3:
            await self.l3.delete(key)
        return True

    async def close(self):
        if self.l2:
            await self.l2.close()


# Global cache instance
_cache: Optional[TieredCache] = None


def get_cache() -> TieredCache:
    global _cache
    if _cache is None:
        _cache = TieredCache()
    return _cache