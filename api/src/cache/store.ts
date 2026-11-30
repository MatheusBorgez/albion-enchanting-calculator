export interface CacheStore {
  get(key: string): Promise<string | null>;
  /** Last stored value, including one that is past its TTL. */
  peek(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
}
