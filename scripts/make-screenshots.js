// README 화면 사진과 링크 미리보기 그림(og:image)을 만든다(doc/04 ADR-39).
// 쓰는 법: npm start를 띄운 뒤 node scripts/make-screenshots.js [서버 주소, 기본 http://127.0.0.1:3000]
// 헤드리스 Chrome(환경 변수 CHROME, 기본 google-chrome)이 채널을 실제로 재생한 화면을 소리 없이 찍는다.
// 끝나면 npm run build로 og:image 주소를 맞춘다. 빌드에 넣지 않는다: 화면이 크게 바뀌거나 채널 수가 바뀔 때 손으로 돌려 커밋한다.
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stationList } from '../src/api.js';

const BASE = process.argv[2] ?? 'http://127.0.0.1:3000';
const CHROME = process.env.CHROME ?? 'google-chrome';
const CHANNEL = 'mbc-fm4u';
const ROOT = new URL('../', import.meta.url);
const OUT = { pc: 'doc/images/screenshot-pc.png', mobile: 'doc/images/screenshot-mobile.png', og: 'public/og-image.png' };
// 키는 app.js STORAGE_KEYS와 같다
const KEYS = { region: 'radio.region', theme: 'radio.theme', skin: 'radio.skin' };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function openChrome() {
  const profile = await mkdtemp(join(tmpdir(), 'k-iradio-shots-'));
  const proc = spawn(CHROME, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
    '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--hide-scrollbars', 'about:blank',
  ], { stdio: 'ignore' });
  let port;
  for (let i = 0; i < 100 && !port; i++) {
    await sleep(100);
    port = await readFile(join(profile, 'DevToolsActivePort'), 'utf8').then((t) => t.split('\n')[0]).catch(() => null);
  }
  if (!port) throw new Error(`Chrome을 띄우지 못함: ${CHROME}`);
  const [target] = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).filter((t) => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (!msg.id) return;
    const done = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? done.reject(new Error(msg.error.message)) : done.resolve(msg.result);
  };
  const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const close = async () => {
    ws.close();
    proc.kill();
    await sleep(300);
    await rm(profile, { recursive: true, force: true });
  };
  return { cdp, close };
}

async function evaluate(cdp, expression) {
  const { result, exceptionDetails } = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  return result.value;
}

// 채널을 재생한 화면을 찍는다
async function capture(cdp, { width, height, dpr, theme, skin }) {
  await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile: width < 600 });
  await cdp('Page.navigate', { url: `${BASE}/` });
  await sleep(500);
  await evaluate(cdp, `localStorage.clear();
    localStorage.setItem('${KEYS.region}', 'seoul');
    localStorage.setItem('${KEYS.theme}', '${theme}');
    localStorage.setItem('${KEYS.skin}', '${skin}');`);
  await cdp('Page.navigate', { url: `${BASE}/` });
  const program = await evaluate(cdp, `(async () => {
    const wait = async (test, what) => {
      for (let i = 0; i < 100; i++) { if (test()) return; await new Promise((r) => setTimeout(r, 200)); }
      throw new Error(what);
    };
    await wait(() => document.querySelector('.channel[data-id="${CHANNEL}"]') && typeof state !== 'undefined' && state.stations.length, '목록을 그리지 못함');
    document.querySelector('.channel[data-id="${CHANNEL}"]').click();
    await wait(() => document.querySelector('#nowStatus.is-playing'), '${CHANNEL} 재생되지 않음');
    await wait(() => document.querySelector('#nowProgram').textContent.trim(), '프로그램 이름 없음');
    document.activeElement?.blur();
    scrollTo(0, 0);
    await new Promise((r) => setTimeout(r, 500));
    return document.querySelector('#nowProgram').textContent.trim();
  })()`);
  const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
  console.log(`  ${width}×${height} ${theme}·${skin}: ${program}`);
  return Buffer.from(data, 'base64');
}

const ICON = '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="3.5" fill="currentColor"/><path d="M10.7 10.7a7.5 7.5 0 0 0 0 10.6M21.3 10.7a7.5 7.5 0 0 1 0 10.6M6.63 6.63a13.25 13.25 0 0 0 0 18.74M25.37 6.63a13.25 13.25 0 0 1 0 18.74" fill="none" stroke="currentColor" stroke-width="3.25" stroke-linecap="round"/></svg>';

// 1200×630: 위 가운데에 글자, 아래에 PC 브라우저 창과 휴대폰 화면.
// 정사각형으로 잘려도 남게 모두 가운데 630px 안에 둔다(04 ADR-39).
function ogHtml(pc, phone) {
  const src = (png) => `data:image/png;base64,${png.toString('base64')}`;
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><style>
  body { margin: 0; width: 1200px; height: 630px; overflow: hidden; position: relative; background: #f2f2f7; color: #1d1d1f;
    font-family: system-ui, -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', 'Malgun Gothic', sans-serif; }
  .text { position: absolute; left: 0; right: 0; top: 36px; display: flex; flex-direction: column; align-items: center; text-align: center; }
  .brand { display: flex; align-items: center; gap: 14px; font-size: 46px; font-weight: 700; color: #0071e3; }
  .brand svg { width: 52px; height: 52px; }
  h1 { margin: 6px 0 0; font-size: 70px; line-height: 1.15; font-weight: 800; letter-spacing: -0.02em; }
  p { display: flex; align-items: center; gap: 16px; margin: 12px 0 0; font-size: 31px; line-height: 1.4; color: #3a3a3c; }
  .pill { padding: 5px 22px 7px; border-radius: 999px; background: #0071e3; color: #fff; font-size: 29px; line-height: 1.3; font-weight: 700; }
  .window { position: absolute; left: 302px; top: 270px; width: 515px; border-radius: 12px; overflow: hidden; background: #fff;
    border: 1px solid #c7c7cc; box-shadow: 0 24px 48px rgba(0, 0, 0, 0.18); }
  .bar { display: flex; align-items: center; gap: 6px; height: 26px; padding: 0 12px; background: #e5e5ea; }
  .dot { width: 10px; height: 10px; border-radius: 50%; background: #c7c7cc; }
  .url { flex: 1; margin-left: 10px; padding-left: 10px; border-radius: 6px; background: #fff; font-size: 12px; line-height: 17px; color: #636366; }
  .window img { display: block; width: 100%; }
  .phone { position: absolute; left: 731px; top: 282px; height: 290px; border: 5px solid #1d1d1f; border-radius: 22px; box-shadow: 0 24px 48px rgba(0, 0, 0, 0.28); }
  </style>
  <div class="text">
    <div class="brand">${ICON}<span>k-iradio.dhal.kr</span></div>
    <h1>한국 인터넷 라디오</h1>
    <p>전국 ${stationList.length}개 채널<span class="pill">설치 없이 바로 듣기</span></p>
  </div>
  <div class="window"><div class="bar"><i class="dot"></i><i class="dot"></i><i class="dot"></i><span class="url">k-iradio.dhal.kr</span></div><img src="${src(pc)}" alt=""></div>
  <img class="phone" src="${src(phone)}" alt="">
  </html>`;
}

async function render(cdp, html) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.navigate', { url: 'about:blank' });
  const { frameTree } = await cdp('Page.getFrameTree');
  await cdp('Page.setDocumentContent', { frameId: frameTree.frame.id, html });
  await evaluate(cdp, 'Promise.all([document.fonts.ready, ...[...document.images].map((img) => img.decode())])');
  const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
  return Buffer.from(data, 'base64');
}

const write = async (path, png) => {
  const url = new URL(path, ROOT);
  await mkdir(new URL('./', url), { recursive: true });
  await writeFile(url, png);
  console.log(`${path} ${Math.round(png.length / 1024)}KB`);
};

const { cdp, close } = await openChrome();
try {
  await cdp('Page.enable');
  console.log(`${BASE}에서 ${CHANNEL} 재생 화면을 찍는다`);
  const pc = await capture(cdp, { width: 1280, height: 800, dpr: 1, theme: 'light', skin: 'blue' });
  const mobile = await capture(cdp, { width: 390, height: 844, dpr: 2, theme: 'dark', skin: 'orange' });
  await write(OUT.pc, pc);
  await write(OUT.mobile, mobile);
  // 미리보기 그림에는 재생 영역까지 다 보이게 낮은 화면을 쓴다
  const ogPc = await capture(cdp, { width: 1100, height: 590, dpr: 1, theme: 'light', skin: 'blue' });
  const ogPhone = await capture(cdp, { width: 390, height: 720, dpr: 2, theme: 'dark', skin: 'orange' });
  await write(OUT.og, await render(cdp, ogHtml(ogPc, ogPhone)));
} finally {
  await close();
}
