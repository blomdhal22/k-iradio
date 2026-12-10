// Cloudflare Worker 입구
//
// public/의 정적 파일은 Cloudflare가 이 Worker를 거치지 않고 바로 준다(무료, 횟수 제한 없음).
// 파일이 없는 경로(/api/*)만 이 Worker로 온다. 처리는 Node 서버와 같은 src/api.js가 한다.
//
// Node 서버와 다른 점
// - 스트림 주소 캐시를 메모리와 KV 두 곳에 둔다. Worker는 실행 환경(isolate)이 데이터센터마다,
//   또 부하에 따라 여러 개 생기고 언제든 새로 시작되므로 메모리만으로는 캐시가 금방 비기 때문이다.
//   KV는 하루 쓰기 1,000번이 한도라, 한도를 넘거나 KV가 없으면 메모리만으로 계속 동작한다.
// - fresh=1은 IP마다 1분에 10번까지만 받아 준다(Rate Limiting 바인딩). 바인딩이 없으면 이 제한만 빠진다.

import { handleApi, readFeatures } from './api.js';
import { TtlCache } from './cache.js';
import { MAX_CACHE_MS } from './resolvers.js';

const KV_MIN_TTL_MS = 60_000; // KV는 60초보다 짧은 만료 시간을 받지 않는다.

// 같은 isolate가 받는 요청끼리는 KV를 읽지 않고 메모리에서 재사용한다.
const memory = new TtlCache(MAX_CACHE_MS);

function kvStore(kv, ctx) {
  return {
    async get(key) {
      const hit = memory.get(key);
      if (hit) return hit;
      if (!kv) return null;
      let entry = null;
      try {
        entry = await kv.get(key, 'json');
      } catch (err) {
        console.error(`[kv] 읽기 실패 ${key}: ${err.message}`);
      }
      const ttlMs = entry ? entry.expiresAt - Date.now() : 0;
      if (ttlMs <= 0) return null;
      memory.set(key, entry, ttlMs);
      return entry;
    },

    async set(key, entry, ttlMs) {
      memory.set(key, entry, ttlMs);
      if (!kv || ttlMs < KV_MIN_TTL_MS) return;
      // 응답을 기다리게 하지 않고 응답을 보낸 뒤 마저 쓴다.
      ctx.waitUntil(
        kv
          .put(key, JSON.stringify(entry), { expirationTtl: Math.floor(ttlMs / 1000) })
          .catch((err) => console.error(`[kv] 쓰기 실패 ${key}: ${err.message}`)),
      );
    },
  };
}

async function allowFresh(limiter, request) {
  if (!limiter) return true;
  try {
    const { success } = await limiter.limit({ key: request.headers.get('cf-connecting-ip') ?? 'unknown' });
    if (!success) console.warn('[fresh] IP별 한도 초과: 캐시된 주소를 준다');
    return success;
  } catch (err) {
    console.error(`[fresh] Rate Limiting 오류: ${err.message}`);
    return true;
  }
}

export default {
  async fetch(request, env, ctx) {
    const response = await handleApi(request, {
      store: kvStore(env.STREAM_CACHE, ctx),
      allowFresh: () => allowFresh(env.FRESH_LIMITER, request),
      features: readFeatures((name) => env[name]),
    });
    return response ?? new Response('Not Found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  },
};
