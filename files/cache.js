import { createClient } from 'redis';
import dotenv from 'dotenv';
dotenv.config();

let redisClient = null;
let isConnected = false;

// In-memory LRU fallback cache
class LRUCache {
  constructor(maxSize = 500) {
    this.maxSize = maxSize;
    this.cache = new Map();
  }

  get(key) {
    if (!this.cache.has(key)) return null;
    const value = this.cache.get(key);
    // Move to end (most recently used)
    this.cache.delete(key);
    this.cache.set(key, value);
    return value;
  }

  set(key, value, ttl) {
    if (this.cache.size >= this.maxSize) {
      // Delete least recently used (first entry)
      const firstKey = this.cache.keys().next().value;
      this.cache.delete(firstKey);
    }
    this.cache.set(key, { value, expiresAt: Date.now() + (ttl * 1000) });
  }

  delete(key) {
    this.cache.delete(key);
  }

  flush() {
    this.cache.clear();
  }
}

const memCache = new LRUCache(parseInt(process.env.MAX_FRAME_CACHE || '500'));
const DEFAULT_TTL = parseInt(process.env.CACHE_TTL_SECONDS || '300');

export async function initRedis() {
  try {
    redisClient = createClient({ url: process.env.REDIS_URL || 'redis://localhost:6379' });
    redisClient.on('error', (err) => {
      console.warn('Redis error, falling back to memory cache:', err.message);
      isConnected = false;
    });
    redisClient.on('connect', () => {
      console.log('Redis connected');
      isConnected = true;
    });
    await redisClient.connect();
  } catch (err) {
    console.warn('Redis not available, using in-memory cache:', err.message);
  }
}

export async function cacheGet(key) {
  if (isConnected && redisClient) {
    try {
      const val = await redisClient.get(key);
      return val ? JSON.parse(val) : null;
    } catch (e) {
      isConnected = false;
    }
  }
  // Fallback to memory
  const entry = memCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    memCache.delete(key);
    return null;
  }
  return entry.value;
}

export async function cacheSet(key, value, ttl = DEFAULT_TTL) {
  if (isConnected && redisClient) {
    try {
      await redisClient.setEx(key, ttl, JSON.stringify(value));
      return;
    } catch (e) {
      isConnected = false;
    }
  }
  memCache.set(key, value, ttl);
}

export async function cacheDel(key) {
  if (isConnected && redisClient) {
    try {
      await redisClient.del(key);
    } catch (e) {}
  }
  memCache.delete(key);
}

export async function cacheFlushPattern(pattern) {
  if (isConnected && redisClient) {
    try {
      const keys = await redisClient.keys(pattern);
      if (keys.length > 0) await redisClient.del(keys);
    } catch (e) {}
  }
}

export function getCacheStats() {
  return {
    redisConnected: isConnected,
    memCacheSize: memCache.cache.size,
    fallbackActive: !isConnected,
  };
}
