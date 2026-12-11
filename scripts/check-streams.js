// 전체 채널의 스트림을 점검한다.
//
//   npm run check            모든 채널
//   npm run check -- kbs     id에 'kbs'가 들어간 채널만
//   ORIGIN=http://192.168.0.10:3000 npm run check   다른 기기에서 접속할 주소로 CORS 확인
//   npm run check -- --retry               실패한 것만 20초 뒤 한 번 더 점검(잠깐 끊긴 것을 실패로 세지 않음)
//   npm run check -- --json result.json    결과를 JSON으로도 저장(정기 점검 봇이 읽는다, scripts/check-report.js)
//
// 채널마다 URL을 해석하고, 브라우저처럼 Origin 헤더를 붙여 플레이리스트를 받아 본다.
// HLS는 하위 플레이리스트와 첫 세그먼트까지 내려가서, 상태 코드와 CORS 허용 여부를 확인한다.
// Node로 시간 초과가 나면 curl로 한 번 더 받는다(Node에만 응답하지 않는 서버가 있음, doc/11 ISS-02).

import { writeFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { STATIONS } from '../src/stations.js';
import { resolveSource, resolveVideoSource, OffAirError } from '../src/resolvers.js';

const ORIGIN = process.env.ORIGIN || 'http://localhost:3000';
const TIMEOUT_MS = 8000;
const CONCURRENCY = 8;

const RETRY_DELAY_MS = 20000;

// 인자: [채널 id 일부] [--retry] [--json 파일]
const args = process.argv.slice(2);
const jsonIndex = args.indexOf('--json');
const jsonFile = jsonIndex >= 0 ? args[jsonIndex + 1] : null;
const retry = args.includes('--retry');
const filter = args.find((a, i) => !a.startsWith('--') && !(jsonIndex >= 0 && i === jsonIndex + 1));

function corsOk(res) {
  const allow = res.headers.get('access-control-allow-origin');
  return allow === '*' || allow === ORIGIN;
}

// Node(fetch)에만 응답하지 않는 서버가 있다. 안동MBC는 TLS 연결 뒤 응답이 없지만 curl·브라우저는 정상이다(11 ISS-02).
// 그래서 시간 초과면 curl로 한 번 더 받아 보고, 그 서버는 이번 점검 동안 처음부터 curl로 받는다.
const curlHosts = new Set();

// cors: 화면이 hls.js로 받는 HLS는 CORS 허용이 필요하다. <audio src>로 바로 재생하는 주소는 필요 없다.
async function get(url, { cors = true } = {}) {
  const host = new URL(url).host;
  let res;
  if (curlHosts.has(host)) {
    res = await curlGet(url);
  } else {
    try {
      res = await fetch(url, {
        headers: { origin: ORIGIN },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      if (err.name !== 'TimeoutError') throw err;
      res = await curlGet(url);
      curlHosts.add(host);
    }
  }
  if (!res.ok) throw new Error(`${res.status} ${new URL(url).host}`);
  if (cors && !corsOk(res)) throw new Error(`CORS 불허 ${new URL(url).host}`);
  return res;
}

const execFileAsync = promisify(execFile);
const CURL_URL_MARK = '\n--curl-url--';
const CURL_TRIES = 3;
const CURL_TRY_SECONDS = 5;

// curl로 받아 fetch 응답처럼 쓸 수 있게 돌려준다. stdout에 [응답 헤더(-i, 리다이렉트마다 하나씩)][본문][표시+최종 주소]가 온다.
// (헤더를 /dev/stderr로 따로 받으면, Node가 자식 프로세스 출력을 소켓으로 이어서 curl이 열지 못한다.)
// curl이 없거나 응답 헤더도 못 받으면 원래처럼 시간 초과로 본다.
async function curlGet(url) {
  // 안동MBC 서버는 접속 몇 개 중 하나를 연결만 받고 응답하지 않는다(curl로 10번에 1번꼴). 짧게 기다리며 몇 번 시도한다.
  const args = ['-s', '-i', '-L', '--max-time', String(CURL_TRY_SECONDS), '-H', `Origin: ${ORIGIN}`, '-w', `${CURL_URL_MARK}%{url_effective} %{time_connect} %{time_appconnect}`, url];
  let stdout;
  for (let attempt = 1; !stdout; attempt++) {
    try {
      ({ stdout } = await execFileAsync('curl', args, { encoding: 'buffer', maxBuffer: 32 << 20 }));
    } catch (err) {
      // 끝없는 라디오 스트림(.aac 등)은 시간 초과(종료 코드 28)로 끝나지만 응답 헤더는 받았다.
      if (err.code === 28 && err.stdout?.subarray(0, 5).equals(Buffer.from('HTTP/'))) {
        stdout = err.stdout;
      } else if (err.code === 'ENOENT' || attempt >= CURL_TRIES) {
        const times = attempt > 1 ? `${attempt}번 모두 ` : '';
        throw Object.assign(new Error('시간 초과'), { name: 'TimeoutError', curl: times + curlFailure(err) });
      }
    }
  }
  // 헤더 덩어리를 차례로 떼어 내고 마지막 것을 쓴다.
  let rest = stdout;
  let head = '';
  while (rest.subarray(0, 5).equals(Buffer.from('HTTP/'))) {
    const end = rest.indexOf('\r\n\r\n');
    if (end < 0) break;
    head = rest.subarray(0, end).toString('latin1');
    rest = rest.subarray(end + 4);
  }
  const [statusLine = '', ...headerLines] = head.split('\r\n');
  const status = Number(statusLine.split(' ')[1]) || 0;
  const headers = new Headers();
  for (const line of headerLines) {
    const i = line.indexOf(':');
    try {
      if (i > 0) headers.append(line.slice(0, i).trim(), line.slice(i + 1).trim());
    } catch {
      // 이상한 헤더는 건너뛴다.
    }
  }
  const at = rest.lastIndexOf(CURL_URL_MARK);
  const body = at >= 0 ? rest.subarray(0, at) : rest;
  return {
    ok: status >= 200 && status < 300,
    status,
    url: at >= 0 ? rest.subarray(at + CURL_URL_MARK.length).toString().split(' ')[0] : url,
    headers,
    body: null,
    viaCurl: true,
    text: async () => body.toString('utf8'),
  };
}

// curl이 어디서 멈췄는지(점검 결과의 원인 칸에 들어간다)
function curlFailure(err) {
  if (err.code === 'ENOENT') return 'curl 없음';
  const tail = err.stdout?.toString('latin1') ?? '';
  const at = tail.lastIndexOf(CURL_URL_MARK);
  const [, connect = '0', tls = '0'] = at >= 0 ? tail.slice(at + CURL_URL_MARK.length).split(' ') : [];
  const phase = Number(connect) === 0 ? '연결 안 됨' : Number(tls) === 0 ? 'TLS 연결 안 됨' : '연결 뒤 응답 없음';
  return err.code === 28 ? phase : `종료 코드 ${err.code}, ${phase}`;
}

// 플레이리스트에서 주석이 아닌 첫 줄을 절대 URL로
function firstEntry(playlist, baseUrl) {
  const line = playlist.split(/\r?\n/).map((l) => l.trim()).find((l) => l && !l.startsWith('#'));
  return line ? new URL(line, baseUrl).href : null;
}

async function checkHls(url) {
  let playlistUrl = url;
  let viaCurl = false;
  for (let depth = 0; depth < 3; depth++) {
    const res = await get(playlistUrl);
    viaCurl ||= Boolean(res.viaCurl);
    const body = await res.text();
    if (!body.startsWith('#EXTM3U')) throw new Error('HLS 플레이리스트가 아님');

    const entry = firstEntry(body, res.url);
    if (!entry) throw new Error('빈 플레이리스트');

    if (body.includes('#EXT-X-STREAM-INF')) {
      playlistUrl = entry; // 하위 플레이리스트로 내려간다.
      continue;
    }
    const seg = await get(entry);
    await seg.body?.cancel();
    return viaCurl || seg.viaCurl ? 'HLS (Node는 응답 없음, curl로 확인)' : 'HLS';
  }
  throw new Error('플레이리스트가 너무 깊음');
}

async function checkDirect(url) {
  const res = await get(url, { cors: false });
  const type = res.headers.get('content-type') ?? '';
  await res.body?.cancel();
  if (!/^audio\/|^application\/octet-stream|mpegurl/i.test(type)) throw new Error(`알 수 없는 형식 ${type}`);
  return type.split(';')[0] + (res.viaCurl ? ' (curl로 확인)' : '');
}

async function check(station, variant) {
  const source = variant === 'bora' ? station.bora : station.source;
  const label = variant === 'bora' ? `${station.name} (보이는 라디오)` : station.name;
  const started = Date.now();
  try {
    // 영상은 서버와 같은 방식으로 "지금 나오는지"부터 확인한다.
    const video = variant === 'bora' || station.video;
    const url = video ? await resolveVideoSource(source) : await resolveSource(source);
    const kind = url.includes('.m3u8') ? await checkHls(url) : await checkDirect(url);
    return { ok: true, id: station.id, variant, label, note: kind, ms: Date.now() - started };
  } catch (err) {
    const ms = Date.now() - started;
    // 영상이 나가지 않는 시간. 고장이 아니므로 따로 센다.
    if (err instanceof OffAirError) return { ok: true, off: true, id: station.id, variant, label, note: err.message, ms };
    // 서버가 중간 인증서를 보내지 않는 경우. Node는 거부하지만 브라우저는 보통 스스로 받아 와서 재생한다.
    if (TLS_CHAIN_ERRORS.has(err.cause?.code)) {
      return { ok: true, warn: true, id: station.id, variant, label, note: '중간 인증서 누락 (브라우저에서 확인 필요)', ms };
    }
    const reason = err.name === 'TimeoutError' ? (err.curl ? `시간 초과(curl도 ${err.curl})` : '시간 초과') : err.message;
    return { ok: false, id: station.id, variant, label, note: reason, ms };
  }
}

const TLS_CHAIN_ERRORS = new Set(['UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY']);

async function runAll(jobs) {
  const results = new Array(jobs.length);
  let next = 0;
  async function worker() {
    while (next < jobs.length) {
      const i = next++;
      results[i] = await jobs[i]();
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return results;
}

const targets = STATIONS.filter((s) => !filter || s.id.includes(filter));
const jobs = targets.flatMap((s) => [
  () => check(s, 'radio'),
  ...(s.bora ? [() => check(s, 'bora')] : []),
]);

console.log(`채널 ${targets.length}개 (점검 ${jobs.length}건) 확인 중…\n`);
const results = await runAll(jobs);

if (retry) {
  const again = results.map((r, i) => (r.ok ? null : i)).filter((i) => i !== null);
  if (again.length) {
    console.log(`실패 ${again.length}건을 ${RETRY_DELAY_MS / 1000}초 뒤 다시 점검합니다…\n`);
    await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
    const second = await runAll(again.map((i) => jobs[i]));
    again.forEach((i, k) => {
      results[i] = second[k];
    });
  }
}

for (const r of results) {
  const mark = r.off ? ' OFF ' : r.warn ? 'WARN ' : r.ok ? '  OK ' : 'FAIL ';
  console.log(`${mark} ${r.id.padEnd(22)} ${r.label}  — ${r.note} (${r.ms}ms)`);
}

const failed = results.filter((r) => !r.ok);
const warned = results.filter((r) => r.warn);
const offAir = results.filter((r) => r.off);
const succeeded = results.length - failed.length - warned.length - offAir.length;
console.log(`\n성공 ${succeeded} / 경고 ${warned.length} / 영상 없는 시간 ${offAir.length} / 실패 ${failed.length}`);
if (jsonFile) {
  const status = (r) => (r.off ? 'off' : r.warn ? 'warn' : r.ok ? 'ok' : 'fail');
  writeFileSync(
    jsonFile,
    JSON.stringify(
      {
        checkedAt: new Date().toISOString(),
        origin: ORIGIN,
        // 점검한 곳의 나라 코드(KR, US …). 정기 점검이 넣어 준다(stream-check.yml). 로컬에서는 비워 둔다.
        location: process.env.CHECK_LOCATION || null,
        filter: filter ?? null,
        results: results.map((r) => ({ key: `${r.id}:${r.variant}`, id: r.id, variant: r.variant, label: r.label, status: status(r), note: r.note })),
      },
      null,
      2,
    ),
  );
  console.log(`결과를 ${jsonFile}에 저장했습니다.`);
}
if (failed.length) process.exitCode = 1;
