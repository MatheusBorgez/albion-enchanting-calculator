import type { AppConfig } from "../config.js";
import { MemoryCache } from "./memory.js";
import type { CacheStore } from "./store.js";

export async function createCache(config: AppConfig): Promise<CacheStore> {
  if (config.driver === "memory") {
    return new MemoryCache();
  }
  if (config.driver === "redis") {
    const { RedisCache } = await import("./redis.js");
    return new RedisCache(config.redisUrl);
  }
  const { FirestoreCache } = await import("./firestore.js");
  return new FirestoreCache(config.firestoreCollection, config.firestoreProjectId);
}
