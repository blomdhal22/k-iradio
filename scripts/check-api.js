// 서버 API 점검: 전체 채널의 /api/stream/:id 를 불러 상태 코드를 모은다.
//
// npm run check는 이 PC에서 해석기를 직접 돌린다. 이 스크립트는 실행 중인 서버(로컬 Node,
// 로컬 Worker, 배포된 Worker)에 HTTP로 물어서, 그 서버가 있는 곳에서 방송사 API가 되는지 본다.
// 특히 배포 후 Cloudflare에서 방송사 API가 막히지 않는지 확인하는 데 쓴다(doc/12 §8.4).
//
//   npm run check:api                                   # http://localhost:3000
//   npm run check:api -- http://127.0.0.1:8787          # 로컬 Worker
//   npm run check:api -- https://k-iradio.{서브도메인}.workers.dev

const BASE = (process.argv[2] ?? 'http://localhost:3000').replace(/\/+$/, '');
const CONCURRENCY = 6; // Worker 무료 한도와 방송사 부담을 생각해 동시 요청을 줄인다.

const res = await fetch(`${BASE}/api/stations`);
if (!res.ok) {
  console.error(`${BASE}/api/stations 응답 ${res.status}`);
  process.exit(1);
}
const { stations } = await res.json();
const pop = res.headers.get('cf-ray')?.split('-')[1]; // Cloudflare 데이터센터 코드(ICN=서울 등)

const results = [];
const queue = [...stations];
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    for (let s; (s = queue.shift()); ) {
      const started = Date.now();
      try {
        const r = await fetch(`${BASE}/api/stream/${s.id}`);
        const body = await r.json().catch(() => ({}));
        results.push({ s, status: r.status, ms: Date.now() - started, url: body.url, error: body.error, direct: body.direct });
      } catch (err) {
        results.push({ s, status: 0, ms: Date.now() - started, error: err.message });
      }
    }
  }),
);

// 502 + direct: 서버는 KBS 주소를 못 받았지만 화면은 브라우저가 KBS에 직접 물어 재생한다(doc/04 ADR-14).
// 배포된 Worker가 해외 데이터센터에서 돌 때 KBS 지역국에서 생긴다. 실패로 세지 않고 따로 보여 준다.
const isDirect = (r) => r.status === 502 && r.direct;
const isFail = (r) => r.status !== 200 && r.status !== 503 && !isDirect(r);
const count = (pred) => results.filter(pred).length;
console.log(`${BASE}${pop ? `  (Cloudflare 데이터센터 ${pop})` : ''}`);
console.log(`채널 ${results.length}개: 200 ${count((r) => r.status === 200)}, 영상 없음(503) ${count((r) => r.status === 503)}, 브라우저 직접 조회(502+direct) ${count(isDirect)}, 실패 ${count(isFail)}`);

// http:// 주소는 목록의 httpOnly 표시와 맞아야 한다(HTTPS 페이지가 이 값으로 안내한다).
const mismatch = results.filter((r) => r.url && r.url.startsWith('http://') !== Boolean(r.s.httpOnly));
console.log(`http:// 주소 ${count((r) => r.url?.startsWith('http://'))}개, httpOnly 표시와 ${mismatch.length ? `불일치 ${mismatch.length}개` : '일치'}`);

const direct = results.filter(isDirect);
if (direct.length) console.log(`  DIRECT ${direct.map((r) => r.s.id).join(', ')}`);
for (const r of results.filter(isFail)) {
  console.log(`  FAIL ${String(r.status).padEnd(3)} ${r.s.id.padEnd(22)} ${r.error ?? ''}`);
}
for (const r of mismatch) console.log(`  불일치 ${r.s.id} ${r.url}`);
const slow = [...results].sort((a, b) => b.ms - a.ms).slice(0, 5);
console.log(`가장 느린 5개: ${slow.map((r) => `${r.s.id} ${r.ms}ms`).join(', ')}`);

process.exitCode = results.some(isFail) || mismatch.length ? 1 : 0;
