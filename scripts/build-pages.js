// 검색용 채널·권역 페이지(doc/04 ADR-38). public/index.html을 틀로 써서 만든다.
//   public/ch/{id}.html      채널 191개
//   public/region/{id}.html  수도권 밖 권역 8개(수도권은 첫 화면)
//   public/sitemap.xml
//   public/index.html        build: 표시 사이(권역 탭·첫 목록·버전)와 og:image 주소만 다시 쓴다
// npm run build가 부른다. 탭·카드·재생 영역 HTML은 public/app.js와 같아야 한다(HTTPS 배포 기준).

import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const SITE = 'https://k-iradio.dhal.kr';
export const NEW_TAB_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 4h7v7M20 4l-9 9"/><path d="M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/></svg>';

const FREQ_UNIT = { FM: 'MHz', AM: 'kHz' };
const FREQ_DESC_MAX = 4;
const REGION_DESC_MAX = 5;
const PITCH = '설치·로그인 없이 브라우저에서 바로 듣는 무료 웹 라디오입니다.';

const esc = (text) =>
  String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const visibleIn = (stations, region) => stations.filter((s) => s.regions.includes('*') || s.regions.includes(region));

// app.js freqTexts의 첫 문구와 freqDetail
function freqText(list) {
  if (list.length > 2) return `${list[0].band} ${list[0].value}${FREQ_UNIT[list[0].band]} 외 ${list.length - 1}`;
  return list
    .map((f, i) => `${list[i - 1]?.band === f.band ? '' : `${f.band} `}${f.value}${list[i + 1]?.band === f.band ? '' : FREQ_UNIT[f.band]}`)
    .join(' · ');
}
const freqDetail = (list) =>
  list.map((f, i) => `${list[i - 1]?.area === f.area ? '' : `${f.area} `}${f.band} ${f.value}${FREQ_UNIT[f.band]}`).join(' · ');

// app.js renderChannels와 같은 카드
function card(station, currentId) {
  const cls = station.httpOnly ? 'channel is-http' : 'channel';
  const current = station.id === currentId ? ' aria-current="true"' : '';
  const tip = station.httpOnly ? ' title="새 탭에서 재생됩니다"' : '';
  let badge = '';
  if (station.httpOnly) badge = `<span class="badge is-icon" role="img" aria-label="새 탭에서 열림">${NEW_TAB_ICON}</span>`;
  else if (station.video || station.hasBora) badge = '<span class="badge">보이는</span>';
  const desc = station.desc
    ? `<span class="channel-desc">${station.desc.split(' · ').map((part) => `<span>${esc(part)}</span>`).join(' · ')}</span>`
    : '';
  return (
    `<a class="${cls}" href="/ch/${station.id}" data-id="${station.id}"${tip}${current}>` + // 속성 순서도 app.js와 같다
    `<span class="channel-label"><span class="channel-head"><span class="channel-name">${esc(station.name)}</span>${badge}</span>${desc}</span></a>`
  );
}

function channelList(stations, region, currentId) {
  const groups = new Map();
  for (const station of visibleIn(stations, region)) {
    if (!groups.has(station.group)) groups.set(station.group, []);
    groups.get(station.group).push(station);
  }
  return [...groups]
    .map(([name, list]) => `<section class="group"><h2>${esc(name)}</h2><div class="grid">${list.map((s) => card(s, currentId)).join('')}</div></section>`)
    .join('\n');
}

// app.js renderTabs와 같은 탭. 첫 권역은 첫 화면
const regionTabs = (regions, currentId) =>
  regions.map((r, i) => `<a href="${i ? `/region/${r.id}` : '/'}" aria-current="${r.id === currentId}">${esc(r.name)}</a>`).join('');

// pattern이 꼭 한 번 나와야 바꾼다. 없으면 name을 넣어 실패한다.
function replaceOnce(html, pattern, replacement, name) {
  const count = (html.match(new RegExp(pattern.source, 'g')) ?? []).length;
  if (count !== 1) throw new Error(`틀(public/index.html)에서 ${name}을(를) 한 번 찾아야 하는데 ${count}번 찾았습니다`);
  return html.replace(pattern, replacement);
}

// 정보 창의 버전 글자(doc/12 §8.6). CHANGELOG에 "## {버전} ({날짜})" 제목이 없으면 아직 배포하지 않은 버전이다.
export function versionText(version, changelog) {
  const line = changelog.split('\n').find((l) => l.startsWith(`## ${version} (`));
  const date = line?.match(/\((\d{4}-\d{2}-\d{2})\)$/)?.[1];
  return date ? `버전 ${version} (${date})` : '배포 전 버전';
}

// 링크 미리보기 그림 주소. 그림이 바뀌면 주소도 바뀌어 카카오톡 등이 저장해 둔 옛 그림을 쓰지 않는다(doc/04 ADR-39).
export const ogImageUrl = (png) => `${SITE}/og-image.png?v=${createHash('sha256').update(png).digest('hex').slice(0, 8)}`;

function setBody(html, { pageRegion, pageRegions, channel, regions, stations }) {
  const attrs = `lang="ko" data-page-region="${pageRegion}" data-page-regions="${pageRegions}"${channel ? ` data-page-channel="${channel.id}"` : ''}`;
  html = replaceOnce(html, /<html[^>]*>/, `<html ${attrs}>`, '<html>');
  html = replaceOnce(html, /(<!-- build:list -->)[\s\S]*?(<!-- \/build:list -->)/, (_, a, b) => `${a}\n${channelList(stations, pageRegion, channel?.id)}\n${b}`, 'build:list');
  html = replaceOnce(html, /(<!-- build:tabs -->)[\s\S]*?(<!-- \/build:tabs -->)/, (_, a, b) => `${a}${regionTabs(regions, pageRegion)}${b}`, 'build:tabs');
  return html;
}

function setHead(html, { title, description, url, heading }) {
  const sets = [
    [/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`, '<title>'],
    [/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(description)}" />`, 'description'],
    [/<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${url}" />`, 'canonical'],
    [/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${esc(title)}" />`, 'og:title'],
    [/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${esc(description)}" />`, 'og:description'],
    [/<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${url}" />`, 'og:url'],
    [/\n\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/, '', 'JSON-LD'],
    [/<h1 class="visually-hidden">[^<]*<\/h1>/, `<h1 class="visually-hidden">${esc(heading)}</h1>`, 'h1'],
  ];
  for (const [pattern, replacement, name] of sets) html = replaceOnce(html, pattern, () => replacement, name);
  return html;
}

// 채널을 골라 둔 재생 영역(app.js updateControls와 같은 모양)
function setPlayer(html, station, region) {
  const list = (station.freq ?? []).filter((f) => !f.region || f.region === region);
  const page = station.timetable || station.home;
  html = replaceOnce(html, /<div class="now is-empty">/, '<div class="now">', '.now.is-empty');
  html = replaceOnce(html, /(<div id="nowTitle"[^>]*>)[^<]*(<\/div>)/, (_, a, b) => `${a}${esc(station.name)}${b}`, 'nowTitle');
  html = replaceOnce(html, /(<div id="nowProgram"[^>]*>)[^<]*(<\/div>)/, (_, a, b) => `${a}${esc(station.desc ?? '')}${b}`, 'nowProgram');
  html = replaceOnce(html, /(<button id="copyBtn"[^>]*?) hidden>/, '$1 disabled>', 'copyBtn');
  html = replaceOnce(html, /<a id="homeLink" class="([^"]*)"([^>]*?) hidden>/, (_, cls, rest) =>
    page
      ? `<a id="homeLink" class="${cls}${page === station.timetable ? ' is-timetable' : ''}"${rest} href="${esc(page.url)}" title="${esc(page.label)}" aria-label="${esc(page.label)}, 새 탭에서 열림">`
      : `<a id="homeLink" class="${cls}"${rest} hidden>`,
  'homeLink');
  html = replaceOnce(html, /<button id="nowFreq"([^>]*?) hidden><\/button>/, (all, rest) =>
    list.length ? `<button id="nowFreq"${rest} title="${esc(freqDetail(list))}">${esc(freqText(list))}</button>` : all,
  'nowFreq');
  return html;
}

function channelPage(base, station, ctx) {
  const pageRegion = station.regions.includes('*') ? ctx.regions[0].id : station.regions[0];
  const freq = station.freq ?? [];
  const first = freq[0];
  const name = `${station.name} 실시간 듣기`;
  const title = `${name}${first ? ` · ${first.band} ${first.value}${FREQ_UNIT[first.band]}` : ''} | k-iradio`;
  const freqDesc = freq.length
    ? `주파수 ${freqDetail(freq.slice(0, FREQ_DESC_MAX))}${freq.length > FREQ_DESC_MAX ? ` 외 ${freq.length - FREQ_DESC_MAX}` : ''}`
    : '';
  const description = [name, station.desc, freqDesc].filter(Boolean).join('. ') + '. ' + PITCH;
  let html = setHead(base, { title, description, url: `${SITE}/ch/${station.id}`, heading: name });
  html = setBody(html, { ...ctx, pageRegion, pageRegions: station.regions.join(' '), channel: station });
  return setPlayer(html, station, pageRegion);
}

function regionPage(base, region, ctx) {
  const list = visibleIn(ctx.stations, region.id);
  const firsts = new Map(); // 그룹 → 그 그룹의 첫 채널. 그 권역 채널을 전국 채널보다 먼저
  for (const s of list) {
    const held = firsts.get(s.group);
    if (!held || (held.regions.includes('*') && !s.regions.includes('*'))) firsts.set(s.group, s);
  }
  const picks = [...firsts.values()].slice(0, REGION_DESC_MAX).map((s) => s.name);
  const name = `${region.name} 라디오 실시간 듣기`;
  const title = `${name} · ${list.length}개 채널 | k-iradio`;
  const description = `${region.name} 라디오 ${list.length}개 채널(${picks.join(', ')} 등)을 ${PITCH}`;
  const html = setHead(base, { title, description, url: `${SITE}/region/${region.id}`, heading: name });
  return setBody(html, { ...ctx, pageRegion: region.id, pageRegions: region.id });
}

const sitemapXml = (urls) =>
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map((url) => `  <url><loc>${url}</loc></url>\n`).join('') +
  '</urlset>\n';

// template: public/index.html. stations: /api/stations의 채널 목록. regions: REGIONS(첫 권역이 첫 화면).
// version: 정보 창에 쓸 글자(versionText). ogImage: 미리보기 그림 주소(ogImageUrl).
// 돌려줌: { index, pages: [{ path: 'ch/{id}.html' | 'region/{id}.html', html }], sitemap }
export function buildPages(template, { stations, regions, version, ogImage }) {
  template = replaceOnce(template, /(<!-- build:version -->)[\s\S]*?(<!-- \/build:version -->)/, (_, a, b) => `${a}${esc(version)}${b}`, 'build:version');
  template = replaceOnce(template, /<meta property="og:image" content="[^"]*" \/>/, () => `<meta property="og:image" content="${esc(ogImage)}" />`, 'og:image');
  const ctx = { stations, regions };
  const index = setBody(template, { ...ctx, pageRegion: regions[0].id, pageRegions: '*' });
  const pages = [
    ...regions.slice(1).map((r) => ({ path: `region/${r.id}.html`, html: regionPage(index, r, ctx) })),
    ...stations.map((s) => ({ path: `ch/${s.id}.html`, html: channelPage(index, s, ctx) })),
  ];
  const sitemap = sitemapXml([
    `${SITE}/`,
    ...regions.slice(1).map((r) => `${SITE}/region/${r.id}`),
    ...stations.map((s) => `${SITE}/ch/${s.id}`),
  ]);
  return { index, pages, sitemap };
}

async function main() {
  const { stationList } = await import('../src/api.js');
  const { REGIONS } = await import('../src/regions.js');
  const rootDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const publicDir = path.join(rootDir, 'public');
  const pkg = JSON.parse(await readFile(path.join(rootDir, 'package.json'), 'utf8'));
  const version = versionText(pkg.version, await readFile(path.join(rootDir, 'CHANGELOG.md'), 'utf8'));
  const ogImage = ogImageUrl(await readFile(path.join(publicDir, 'og-image.png')));
  const indexPath = path.join(publicDir, 'index.html');
  const template = await readFile(indexPath, 'utf8');
  const { index, pages, sitemap } = buildPages(template, { stations: stationList, regions: REGIONS, version, ogImage });

  if (index !== template) await writeFile(indexPath, index);
  for (const dir of ['ch', 'region']) {
    await rm(path.join(publicDir, dir), { recursive: true, force: true });
    await mkdir(path.join(publicDir, dir));
  }
  for (const { path: file, html } of pages) await writeFile(path.join(publicDir, file), html);
  await writeFile(path.join(publicDir, 'sitemap.xml'), sitemap);
  console.log(`페이지 ${pages.length}개, sitemap 주소 ${pages.length + 1}개${index === template ? '' : ', index.html 갱신'}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
