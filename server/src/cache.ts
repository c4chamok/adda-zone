import type {
  ConversationDTO,
  MessageDTO,
  OnlineStatus,
  PublicUserDTO,
} from './types.ts';

export interface CacheEntry<V> {
  value: V;
  expiresAt: number | null;
  updatedAt: number;
}

export interface CacheOptions {
  defaultTtlMs?: number;
  maxEntries?: number;
}

export interface CacheStats {
  name: string;
  size: number;
  hits: number;
  misses: number;
}

/**
 * Type-safe in-memory server cache backed by JavaScript Map.
 * Supports optional TTL expiration and bounded capacity eviction.
 */
export class ServerCache<K, V> {
  private readonly store = new Map<K, CacheEntry<V>>();
  private readonly defaultTtlMs: number | null;
  private readonly maxEntries: number;
  private hits = 0;
  private misses = 0;
  public readonly name: string;

  constructor(name: string, options: CacheOptions = {}) {
    this.name = name;
    this.defaultTtlMs = options.defaultTtlMs ?? null;
    this.maxEntries = options.maxEntries ?? 1000;
  }

  public set(key: K, value: V, ttlMs?: number): void {
    const effectiveTtl = ttlMs ?? this.defaultTtlMs;
    const now = Date.now();
    const expiresAt =
      effectiveTtl !== null && effectiveTtl > 0 ? now + effectiveTtl : null;

    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }

    this.store.set(key, {
      value,
      expiresAt,
      updatedAt: now,
    });
  }

  public get(key: K): V | undefined {
    const entry = this.store.get(key);
    if (!entry) {
      this.misses += 1;
      return undefined;
    }

    if (entry.expiresAt !== null && Date.now() > entry.expiresAt) {
      this.store.delete(key);
      this.misses += 1;
      return undefined;
    }

    // Refresh recency order in Map
    this.store.delete(key);
    this.store.set(key, entry);
    this.hits += 1;
    return entry.value;
  }

  public has(key: K): boolean {
    return this.get(key) !== undefined;
  }

  public delete(key: K): boolean {
    return this.store.delete(key);
  }

  public deleteWhere(predicate: (key: K, value: V) => boolean): number {
    let removed = 0;
    for (const [key, entry] of this.store.entries()) {
      if (predicate(key, entry.value)) {
        this.store.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  public async getOrSet(
    key: K,
    loader: () => Promise<V>,
    ttlMs?: number
  ): Promise<V> {
    const cached = this.get(key);
    if (cached !== undefined) {
      return cached;
    }
    const fresh = await loader();
    this.set(key, fresh, ttlMs);
    return fresh;
  }

  public keys(): K[] {
    this.pruneExpired();
    return Array.from(this.store.keys());
  }

  public values(): V[] {
    this.pruneExpired();
    return Array.from(this.store.values()).map((entry) => entry.value);
  }

  public entries(): Array<[K, V]> {
    this.pruneExpired();
    return Array.from(this.store.entries()).map(([k, entry]) => [
      k,
      entry.value,
    ]);
  }

  public size(): number {
    this.pruneExpired();
    return this.store.size;
  }

  public clear(): void {
    this.store.clear();
  }

  public stats(): CacheStats {
    this.pruneExpired();
    return {
      name: this.name,
      size: this.store.size,
      hits: this.hits,
      misses: this.misses,
    };
  }

  private pruneExpired(): void {
    const now = Date.now();
    for (const [key, entry] of this.store.entries()) {
      if (entry.expiresAt !== null && now > entry.expiresAt) {
        this.store.delete(key);
      }
    }
  }
}

export const userProfileCache = new ServerCache<string, PublicUserDTO>(
  'userProfiles',
  { defaultTtlMs: 60_000, maxEntries: 1000 }
);

export const friendIdsCache = new ServerCache<string, string[]>('friendIds', {
  defaultTtlMs: 60_000,
  maxEntries: 1000,
});

export const conversationListCache = new ServerCache<
  string,
  ConversationDTO[]
>('conversationLists', {
  defaultTtlMs: 30_000,
  maxEntries: 1000,
});

export const messagesCache = new ServerCache<string, MessageDTO[]>('messages', {
  defaultTtlMs: 45_000,
  maxEntries: 1000,
});

export const presenceCache = new ServerCache<string, OnlineStatus>('presence', {
  maxEntries: 2000,
});

export const activeSocketsCache = new ServerCache<string, Set<string>>(
  'activeSockets',
  { maxEntries: 2000 }
);

export function getAllCacheStats(): CacheStats[] {
  return [
    userProfileCache.stats(),
    friendIdsCache.stats(),
    conversationListCache.stats(),
    messagesCache.stats(),
    presenceCache.stats(),
    activeSocketsCache.stats(),
  ];
}
