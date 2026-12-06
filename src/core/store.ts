import { Redis } from "@upstash/redis";

/**
 * A small key-value interface. Features depend on this, not on Redis directly,
 * so tests can use the in-memory version and storage can be swapped later.
 */
export interface KeyValueStore {
  getJson<T>(key: string): Promise<T | null>;
  setJson(key: string, value: unknown, options?: { ttlSeconds?: number }): Promise<void>;
  /** Sets the key only if it does not exist. Returns true if this call set it. */
  claim(key: string, ttlSeconds: number): Promise<boolean>;
  delete(key: string): Promise<void>;
  hashGetAll(key: string): Promise<Record<string, string>>;
  hashSet(key: string, field: string, value: string): Promise<void>;
  hashDelete(key: string, field: string): Promise<void>;
}

/** Prefixes every key, so each feature gets its own namespace (e.g. "birthdays:entries"). */
export function scoped(store: KeyValueStore, namespace: string): KeyValueStore {
  const k = (key: string) => `${namespace}:${key}`;
  return {
    getJson: (key) => store.getJson(k(key)),
    setJson: (key, value, options) => store.setJson(k(key), value, options),
    claim: (key, ttl) => store.claim(k(key), ttl),
    delete: (key) => store.delete(k(key)),
    hashGetAll: (key) => store.hashGetAll(k(key)),
    hashSet: (key, field, value) => store.hashSet(k(key), field, value),
    hashDelete: (key, field) => store.hashDelete(k(key), field),
  };
}

/** The Redis commands RedisStore uses. Narrow so tests can pass a fake. */
export type RedisLike = Pick<Redis, "get" | "set" | "del" | "hgetall" | "hset" | "hdel">;

/**
 * Turns an HGETALL reply into an object. With automaticDeserialization off, Upstash
 * returns the raw flat array ["field1", "value1", "field2", "value2", ...].
 */
export function hashReplyToRecord(reply: unknown): Record<string, string> {
  if (reply == null) return {};
  if (Array.isArray(reply)) {
    const record: Record<string, string> = {};
    for (let i = 0; i + 1 < reply.length; i += 2) record[String(reply[i])] = String(reply[i + 1]);
    return record;
  }
  if (typeof reply === "object") {
    return Object.fromEntries(Object.entries(reply).map(([k, v]) => [k, String(v)]));
  }
  throw new Error(`Unexpected HGETALL reply: ${typeof reply}`);
}

export class RedisStore implements KeyValueStore {
  constructor(private readonly redis: RedisLike) {}

  async getJson<T>(key: string): Promise<T | null> {
    const raw = await this.redis.get<string>(key);
    return raw == null ? null : (JSON.parse(raw) as T);
  }

  async setJson(key: string, value: unknown, options?: { ttlSeconds?: number }): Promise<void> {
    const raw = JSON.stringify(value);
    if (options?.ttlSeconds) await this.redis.set(key, raw, { ex: options.ttlSeconds });
    else await this.redis.set(key, raw);
  }

  async claim(key: string, ttlSeconds: number): Promise<boolean> {
    return (await this.redis.set(key, "1", { nx: true, ex: ttlSeconds })) === "OK";
  }

  async delete(key: string): Promise<void> {
    await this.redis.del(key);
  }

  async hashGetAll(key: string): Promise<Record<string, string>> {
    return hashReplyToRecord(await this.redis.hgetall(key));
  }

  async hashSet(key: string, field: string, value: string): Promise<void> {
    await this.redis.hset(key, { [field]: value });
  }

  async hashDelete(key: string, field: string): Promise<void> {
    await this.redis.hdel(key, field);
  }
}

/** In-memory store for tests and local experiments. TTLs are ignored. */
export class MemoryStore implements KeyValueStore {
  private readonly values = new Map<string, string>();
  private readonly hashes = new Map<string, Map<string, string>>();

  async getJson<T>(key: string): Promise<T | null> {
    const raw = this.values.get(key);
    return raw === undefined ? null : (JSON.parse(raw) as T);
  }
  async setJson(key: string, value: unknown): Promise<void> {
    this.values.set(key, JSON.stringify(value));
  }
  async claim(key: string): Promise<boolean> {
    if (this.values.has(key)) return false;
    this.values.set(key, "1");
    return true;
  }
  async delete(key: string): Promise<void> {
    this.values.delete(key);
    this.hashes.delete(key);
  }
  async hashGetAll(key: string): Promise<Record<string, string>> {
    return Object.fromEntries(this.hashes.get(key) ?? []);
  }
  async hashSet(key: string, field: string, value: string): Promise<void> {
    const hash = this.hashes.get(key) ?? new Map<string, string>();
    hash.set(field, value);
    this.hashes.set(key, hash);
  }
  async hashDelete(key: string, field: string): Promise<void> {
    this.hashes.get(key)?.delete(field);
  }
}

let shared: KeyValueStore | undefined;

/**
 * The production store. Reads KV_REST_API_URL/TOKEN (added by the Vercel Marketplace
 * Upstash integration) or UPSTASH_REDIS_REST_URL/TOKEN.
 */
export function getStore(): KeyValueStore {
  shared ??= new RedisStore(Redis.fromEnv({ automaticDeserialization: false }));
  return shared;
}
