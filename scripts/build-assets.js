// Cloudflare 배포용 정적 파일 준비: hls.js를 public/vendor/로 복사한다.
//
// Node 서버는 /vendor/hls.min.js를 node_modules에서 바로 주지만,
// Workers는 public/ 안의 파일만 정적 파일로 내보내므로 복사해 둬야 한다.
// wrangler dev·deploy가 실행 전에 이 스크립트를 부른다(wrangler.jsonc의 build.command).
// hls.js는 Apache-2.0 라이선스라 라이선스 파일도 함께 배포한다.

import { copyFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HLS_DIR = path.join(ROOT, 'node_modules', 'hls.js');
const OUT_DIR = path.join(ROOT, 'public', 'vendor');

const FILES = [
  ['dist/hls.min.js', 'hls.min.js'],
  ['dist/hls.min.js.map', 'hls.min.js.map'], // 개발자 도구가 요청한다. 없으면 그 요청이 Worker까지 간다.
  ['LICENSE', 'hls.js-LICENSE.txt'],
];

await mkdir(OUT_DIR, { recursive: true });
for (const [from, to] of FILES) {
  await copyFile(path.join(HLS_DIR, from), path.join(OUT_DIR, to));
}
console.log(`hls.js → ${path.relative(ROOT, OUT_DIR)}/ 복사 완료`);
