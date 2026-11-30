import { Redis } from "ioredis";
import type { CacheStore } from "./store.js";

export class RedisCache implements CacheStore {
  private readonly redis: Redis;

  constructor(url: string) {
    this.redis = new Redis(url, {
      maxRetriesPerRequest: 2,
      connectTimeout: 2_000,
      lazyConnect: true,
      enableReadyCheck: false,
    });
    this.redis.on("error", (error: Error) => {
      console.error(`Redis: ${error.message}`);
    });
  }

  async get(key: string): Promise<string | null> {
    return this.redis.get(this.storageKey(key));
  }

  async peek(key: string): Promise<string | null> {
    return this.get(key);
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    await this.redis.set(this.storageKey(key), value, "EX", ttlSeconds);
  }

  private storageKey(key: string): string {
    return `albion:${key}`;
  }
}
