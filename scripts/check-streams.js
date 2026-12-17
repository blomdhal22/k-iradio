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
// Node로 시간 초과가 나면 curl, 그래도 안 되면 Chrome으로 받아 본다(브라우저가 아닌 접속을 막는 서버가 있음, doc/11 ISS-02).

import { writeFileSync, readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFile, spawn } from 'node:child_process';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { STATIONS } from '../src/stations.js';
import { resolveSource, resolveVideoSource, OffAirError } from '../src/resolvers.js';

const ORIGIN = process.env.ORIGIN || 'http://localhost:3000';
const TIMEOUT_MS = 8000;
const CONCURRENCY = 8;

const RETRY_DELAY_MS = 20000;

// 주소가 여러 개인 서버에서 주소 하나의 연결을 기다리는 시간. Node 기본값(250ms)은 집 NAS를 거치는 정기 점검에서
// 먼 서버(씨알, Cloudflare LAX)에 연결하기에 짧다. TIMEOUT_MS보다 짧아야 다음 주소도 시도한다.
const CONNECT_ATTEMPT_MS = 3000;
net.setDefaultAutoSelectFamilyAttemptTimeout(CONNECT_ATTEMPT_MS);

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

// 받는 방법: Node(fetch) → curl → 브라우저(Chrome) 순서. 시간 초과면 다음 방법으로 넘어간다.
// 브라우저가 아닌 접속을 막거나 접속 일부에 응답하지 않는 방송사 서버가 있다. 안동MBC는 이 PC에서 Node는 늘,
// curl은 가끔 응답이 없고, 집 NAS를 거친 정기 점검(GitHub 서버의 curl)에서는 늘 응답이 없었다(doc/11 ISS-02).
// 한 번 넘어간 서버는 이번 점검 동안 그 방법부터 쓴다.
const VIA_ORDER = ['node', 'curl', 'browser'];
const hostVia = new Map();
const timeoutError = (detail) => Object.assign(new Error('시간 초과'), { name: 'TimeoutError', detail });

// cors: 화면이 hls.js로 받는 HLS는 CORS 허용이 필요하다. <audio src>로 바로 재생하는 주소는 필요 없다.
async function get(url, { cors = true } = {}) {
  const host = new URL(url).host;
  let via = hostVia.get(host) ?? 'node';
  const failures = [];
  for (;;) {
    let res;
    try {
      res = via === 'node' ? await nodeGet(url) : via === 'curl' ? await curlGet(url) : await browserGet(url);
    } catch (err) {
      if (err.name !== 'TimeoutError') throw err;
      if (err.detail) failures.push(err.detail);
      const next = VIA_ORDER[VIA_ORDER.indexOf(via) + 1];
      if (!next) throw timeoutError(failures.join(', '));
      via = next;
      continue;
    }
    if (via !== 'node') hostVia.set(host, via);
    if (!res.ok) throw new Error(`${res.status} ${host}`);
    // 브라우저로 받았으면 브라우저가 이미 CORS를 검사했다.
    if (cors && res.via !== 'browser' && !corsOk(res)) throw new Error(`CORS 불허 ${host}`);
    return res;
  }
}

function nodeGet(url) {
  return fetch(url, { headers: { origin: ORIGIN }, signal: AbortSignal.timeout(TIMEOUT_MS) });
}

const execFileAsync = promisify(execFile);
const CURL_URL_MARK = '\n--curl-url--';
const CURL_TRIES = 3;
const CURL_TRY_SECONDS = 5;
const CURL_BIN = process.env.CURL_BIN || 'curl';

// curl로 받아 fetch 응답처럼 쓸 수 있게 돌려준다. stdout에 [응답 헤더(-i, 리다이렉트마다 하나씩)][본문][표시+최종 주소]가 온다.
// (헤더를 /dev/stderr로 따로 받으면, Node가 자식 프로세스 출력을 소켓으로 이어서 curl이 열지 못한다.)
// curl이 없거나 응답 헤더도 못 받으면 원래처럼 시간 초과로 본다.
async function curlGet(url) {
  // 안동MBC 서버는 접속 몇 개 중 하나를 연결만 받고 응답하지 않는다(curl로 10번에 1번꼴). 짧게 기다리며 몇 번 시도한다.
  const args = ['-s', '-i', '-L', '--max-time', String(CURL_TRY_SECONDS), '-H', `Origin: ${ORIGIN}`, '-w', `${CURL_URL_MARK}%{url_effective} %{time_connect} %{time_appconnect}`, url];
  let stdout;
  for (let attempt = 1; !stdout; attempt++) {
    try {
      ({ stdout } = await execFileAsync(CURL_BIN, args, { encoding: 'buffer', maxBuffer: 32 << 20 }));
    } catch (err) {
      // 끝없는 라디오 스트림(.aac 등)은 시간 초과(종료 코드 28)로 끝나지만 응답 헤더는 받았다.
      if (err.code === 28 && err.stdout?.subarray(0, 5).equals(Buffer.from('HTTP/'))) {
        stdout = err.stdout;
      } else if (err.code === 'ENOENT' || attempt >= CURL_TRIES) {
        const times = attempt > 1 ? `${attempt}번 모두 ` : '';
        throw timeoutError(err.code === 'ENOENT' ? 'curl 없음' : `curl ${times}${curlFailure(err)}`);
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
    via: 'curl',
    text: async () => body.toString('utf8'),
  };
}

// curl이 어디서 멈췄는지(점검 결과의 원인 칸에 들어간다)
function curlFailure(err) {
  const tail = err.stdout?.toString('latin1') ?? '';
  const at = tail.lastIndexOf(CURL_URL_MARK);
  const [, connect = '0', tls = '0'] = at >= 0 ? tail.slice(at + CURL_URL_MARK.length).split(' ') : [];
  const phase = Number(connect) === 0 ? '연결 안 됨' : Number(tls) === 0 ? 'TLS 연결 안 됨' : '연결 뒤 응답 없음';
  return err.code === 28 ? phase : `종료 코드 ${err.code}, ${phase}`;
}

// 브라우저(Chrome)를 필요할 때 한 번 띄워 두고, 빈 페이지에서 fetch로 받는다. 사용자 브라우저와 같은 접속이 된다.
// Chrome이 없으면 "브라우저 없음"으로 끝난다. CHROME_BIN으로 실행 파일을 지정할 수 있다.
let browser = null;

function startBrowser() {
  browser ??= (async () => {
    const profile = mkdtempSync(path.join(os.tmpdir(), 'k-iradio-check-'));
    // 강제 종료할 때 충돌 보고 프로세스가 프로필에 파일을 쓰지 않게 끈다.
    const flags = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--mute-audio', '--disable-crash-reporter', '--disable-breakpad'];
    // GitHub Actions 서버는 Chrome 샌드박스를 못 쓰는 경우가 있다. 빈 페이지에서 fetch만 하므로 꺼도 된다.
    if (process.env.CI) flags.push('--no-sandbox');
    let proc = null;
    for (const bin of process.env.CHROME_BIN ? [process.env.CHROME_BIN] : ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
      const p = spawn(bin, [...flags, 'about:blank'], { stdio: 'ignore' });
      if (await new Promise((r) => { p.once('spawn', () => r(true)); p.once('error', () => r(false)); })) {
        proc = p;
        break;
      }
    }
    // 지우는 도중 Chrome 쪽 프로세스가 파일을 쓰면 실패할 수 있다. 몇 번 다시 해 보고, 그래도 안 되면 남겨 둔다(점검 결과에는 영향 없음).
    const removeProfile = () => {
      try {
        rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      } catch (err) {
        console.warn(`(Chrome 임시 폴더를 지우지 못함: ${err.code ?? err.message})`);
      }
    };
    if (!proc) {
      removeProfile();
      throw new Error('Chrome 없음');
    }
    // 비정상 종료 때 남기지 않게(이때는 기다릴 수 없어 바로 지운다)
    const onExit = () => {
      proc.kill('SIGKILL');
      removeProfile();
    };
    process.once('exit', onExit);
    // 정상 종료(SIGTERM)는 끝나면서 프로필에 파일을 써서 폴더가 남는다. 강제 종료하고, 끝난 뒤(최대 3초)
    // 늦게 쓰는 하위 프로세스를 잠시 기다렸다가 지운다(바로 지우면 ENOTEMPTY가 난다).
    const cleanup = async () => {
      process.off('exit', onExit);
      if (proc.exitCode === null && proc.signalCode === null) {
        const exited = new Promise((r) => proc.once('exit', r));
        proc.kill('SIGKILL');
        await Promise.race([exited, new Promise((r) => setTimeout(r, 3000))]);
      }
      await new Promise((r) => setTimeout(r, 500));
      removeProfile();
    };
    // Chrome이 고른 포트는 프로필 폴더의 DevToolsActivePort 파일 첫 줄에 적힌다.
    let port = null;
    for (let i = 0; i < 100 && !port; i++) {
      try {
        port = readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0];
      } catch {
        await new Promise((r) => setTimeout(r, 100));
      }
    }
    if (!port) throw new Error('Chrome DevTools에 연결하지 못함');
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', reject, { once: true });
    });
    let id = 0;
    const pending = new Map();
    ws.addEventListener('message', (e) => {
      const msg = JSON.parse(e.data);
      pending.get(msg.id)?.(msg);
      pending.delete(msg.id);
    });
    const evaluate = (expression) =>
      new Promise((resolve) => {
        const i = ++id;
        pending.set(i, resolve);
        ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
      });
    return {
      evaluate,
      async close() {
        ws.close();
        await cleanup();
      },
    };
  })();
  return browser;
}

// 점검 결과와 관계없는 뒷정리라 실패해도 알리기만 한다.
async function closeBrowser() {
  try {
    if (browser) await (await browser.catch(() => null))?.close();
  } catch (err) {
    console.warn(`(Chrome을 닫다가 오류: ${err.message})`);
  }
}

async function browserGet(url) {
  let b;
  try {
    b = await startBrowser();
  } catch {
    throw timeoutError('브라우저 없음');
  }
  // 플레이리스트·조각은 본문을 읽고, 오디오 스트림(끝없이 이어짐)은 헤더만 보고 끊는다. 시도마다 5초.
  const expression = `(async () => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ${CURL_TRY_SECONDS * 1000});
    try {
      const r = await fetch(${JSON.stringify(url)}, { signal: ctrl.signal, cache: 'no-store' });
      const type = r.headers.get('content-type') || '';
      let text = '';
      if (/^audio\\//i.test(type) && !/mpegurl/i.test(type)) r.body?.cancel();
      else text = await r.text();
      return { status: r.status, url: r.url, type, text };
    } catch (e) {
      return { error: e.name === 'AbortError' ? 'timeout' : String(e.message || e.name) };
    } finally {
      clearTimeout(timer);
    }
  })()`;
  // curl과 같이 짧게 기다리며 몇 번 시도한다(첫 접속이 멈추는 서버가 있다).
  let r;
  for (let attempt = 1; attempt <= CURL_TRIES; attempt++) {
    r = (await b.evaluate(expression)).result?.result?.value;
    if (r && r.error !== 'timeout') break;
  }
  if (!r || r.error === 'timeout') throw timeoutError(`브라우저도 ${CURL_TRIES}번 모두 응답 없음`);
  if (r.error) throw new Error(`브라우저에서 받기 실패(${r.error})`);
  return {
    ok: r.status >= 200 && r.status < 300,
    status: r.status,
    url: r.url || url,
    headers: new Headers(r.type ? { 'content-type': r.type } : {}),
    body: null,
    via: 'browser',
    text: async () => r.text,
  };
}

// 플레이리스트에서 주석이 아닌 첫 줄을 절대 URL로
function firstEntry(playlist, baseUrl) {
  const line = playlist.split(/\r?\n/).map((l) => l.trim()).find((l) => l && !l.startsWith('#'));
  return line ? new URL(line, baseUrl).href : null;
}

async function checkHls(url) {
  let playlistUrl = url;
  const vias = new Set();
  for (let depth = 0; depth < 3; depth++) {
    const res = await get(playlistUrl);
    vias.add(res.via);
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
    vias.add(seg.via);
    return 'HLS' + viaNote(vias);
  }
  throw new Error('플레이리스트가 너무 깊음');
}

// Node가 아닌 방법으로 받았으면 결과에 적는다.
function viaNote(vias) {
  if (vias.has('browser')) return ' (Node·curl은 응답 없음, 브라우저로 확인)';
  if (vias.has('curl')) return ' (Node는 응답 없음, curl로 확인)';
  return '';
}

async function checkDirect(url) {
  const res = await get(url, { cors: false });
  const type = res.headers.get('content-type') ?? '';
  await res.body?.cancel();
  if (!/^audio\/|^application\/octet-stream|mpegurl/i.test(type)) throw new Error(`알 수 없는 형식 ${type}`);
  return type.split(';')[0] + viaNote(new Set([res.via]));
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
    const reason = err.name === 'TimeoutError' ? (err.detail ? `시간 초과(${err.detail})` : '시간 초과') : withCauseCodes(err);
    return { ok: false, id: station.id, variant, label, note: reason, ms };
  }
}

// fetch 오류의 실제 원인은 cause에 있다. 주소를 여러 개 시도했으면 cause.errors에 주소별로 들어 있다.
// 예: fetch failed(ETIMEDOUT, EHOSTUNREACH)
function withCauseCodes(err) {
  const codes = new Set([err.cause?.code, ...(err.cause?.errors ?? []).map((e) => e.code)].filter(Boolean));
  return codes.size ? `${err.message}(${[...codes].join(', ')})` : err.message;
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
// 결과를 다 남긴 뒤에 Chrome을 닫는다.
await closeBrowser();
if (failed.length) process.exitCode = 1;
