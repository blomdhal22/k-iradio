import http from 'node:http';
import os from 'node:os';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { STATIONS } from './src/stations.js';
import { MAX_CACHE_MS } from './src/resolvers.js';
import { memoryStore } from './src/cache.js';
import { handleApi, readFeatures } from './src/api.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(ROOT, 'public');
const HLS_JS = path.join(ROOT, 'node_modules', 'hls.js', 'dist', 'hls.min.js');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';

// 해석기로 얻은 URL은 매번 방송사 API를 부르지 않도록 메모리에 두고 재사용한다.
// 보관 시간은 주소마다 다르다(최대 12시간, resolvers.js의 cacheTtlMs).
const store = memoryStore(MAX_CACHE_MS);
const features = readFeatures((name) => process.env[name]); // 기능 스위치(src/api.js)

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

// api.js가 돌려준 웹 표준 Response를 Node 응답으로 옮긴다.
async function sendResponse(res, response) {
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}

async function sendFile(res, filePath) {
  try {
    const data = await readFile(filePath);
    res.writeHead(200, {
      'content-type': MIME[path.extname(filePath)] ?? 'application/octet-stream',
      'cache-control': 'no-cache',
    });
    res.end(data);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
  }
}

async function handleStatic(res, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  const relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  let filePath = path.resolve(PUBLIC_DIR, relative);
  if (!path.extname(filePath)) filePath += '.html'; // /ch/{id} → ch/{id}.html (Cloudflare와 같게, 04 ADR-38)
  if (!filePath.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403).end();
    return;
  }
  await sendFile(res, filePath);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host ?? 'localhost'}`);

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { allow: 'GET, HEAD' }).end();
    return;
  }

  // /api/* 는 Cloudflare Worker와 같은 코드(src/api.js)가 처리한다.
  const response = await handleApi(new Request(url, { method: req.method }), { store, features });
  if (response) return sendResponse(res, response);

  if (url.pathname === '/vendor/hls.min.js') return sendFile(res, HLS_JS);

  return handleStatic(res, url.pathname);
});

// 모든 인터페이스에 바인딩했을 때 다른 기기에서 쓸 주소(IPv4)를 찾는다.
// 도커·가상 브리지(docker0, br-*, veth*, virbr*)는 다른 기기에서 닿지 않으므로 뺀다.
function lanAddresses() {
  return Object.entries(os.networkInterfaces())
    .filter(([name]) => !/^(docker|br-|veth|virbr)/.test(name))
    .flatMap(([, addrs]) => addrs)
    .filter((a) => a.family === 'IPv4' && !a.internal)
    .map((a) => a.address);
}

server.listen(PORT, HOST, () => {
  const anyHost = HOST === '0.0.0.0' || HOST === '::';
  const shownHost = HOST === '127.0.0.1' || anyHost ? 'localhost' : HOST;
  console.log(`라디오 서버 실행 중: http://${shownHost}:${PORT}  (채널 ${STATIONS.length}개)`);
  console.log(`  프로그램 이름(FEATURE_NOW_PLAYING): ${features.nowPlaying ? '켬' : '끔'}`);
  console.log(`  곡 정보(FEATURE_SONG_INFO): ${features.song ? '켬' : '끔'}`);
  if (anyHost) {
    for (const ip of lanAddresses()) console.log(`  같은 네트워크에서: http://${ip}:${PORT}`);
  }
});
