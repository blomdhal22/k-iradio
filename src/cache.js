// 만료 시간이 있는 간단한 메모리 캐시
export class TtlCache {
  #entries = new Map();

  constructor(ttlMs) {
    this.ttlMs = ttlMs;
  }

  get(key) {
    const entry = this.#entries.get(key);
    if (!entry) return undefined;
    if (Date.now() >= entry.expiresAt) {
      this.#entries.delete(key);
      return undefined;
    }
    return entry.value;
  }

  // ttlMs를 주면 이 항목만 그 시간 동안 보관한다.
  set(key, value, ttlMs = this.ttlMs) {
    this.#entries.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  delete(key) {
    this.#entries.delete(key);
  }
}

// 스트림 주소 저장소(api.js가 씀). 항목은 { url, fetchedAt, expiresAt }.
//   get(key)               → 항목 | null
//   set(key, 항목, ttlMs)
// Node 서버는 이 메모리 저장소를, Worker는 같은 모양의 메모리+KV 저장소(worker.js)를 쓴다.
export function memoryStore(maxTtlMs) {
  const cache = new TtlCache(maxTtlMs);
  return {
    async get(key) {
      return cache.get(key) ?? null;
    },
    async set(key, entry, ttlMs) {
      cache.set(key, entry, ttlMs);
    },
  };
}
