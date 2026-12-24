// /api/* 요청 처리
//
// Node 서버(server.js)와 Cloudflare Worker(src/worker.js)가 함께 쓴다.
// 웹 표준 Request를 받아 Response를 돌려주므로 두 환경에서 같은 코드가 그대로 돈다.
// 환경마다 다른 부분은 두 번째 인자로 받는다.
//   store       스트림 주소 저장소 (cache.js의 memoryStore와 같은 모양)
//   allowFresh  () => Promise<boolean>. fresh=1을 받아 줄지. 없으면 늘 허용
//   features    기능 스위치(readFeatures). 없으면 모두 켬

import { REGIONS } from './regions.js';
import { STATIONS, findStation } from './stations.js';
import { resolveSource, resolveVideoSource, isDynamic, cacheTtlMs, OffAirError } from './resolvers.js';
import { TtlCache } from './cache.js';
import { getNowPlaying } from './nowplaying.js';
import { getSong, hasSongInfo } from './song.js';

// fresh=1(주소를 새로 받아 달라는 요청)이 와도, 그 채널 주소를 받은 지 1분이 안 됐으면 방금 받은 주소를 준다.
// 재생 실패 뒤 한 번 다시 시도하는 원래 용도에는 지장이 없고, 같은 요청을 되풀이해서
// 방송사 API를 두드리거나 KV 쓰기 한도(하루 1,000번)를 써 버리는 것을 막는다.
export const FRESH_MIN_INTERVAL_MS = 60_000;

// 영상 주소와 "지금은 영상 없음" 결과는 30초 재사용한다. 영상 확인은 방송사에 두 번 요청하므로
// 같은 확인이 몰리지 않게 하되, 프로그램이 바뀌면 곧 반영되도록 짧게 둔다.
export const VIDEO_CACHE_MS = 30_000;
const videoCache = new TtlCache(VIDEO_CACHE_MS); // 키 → { url } | { offAir: 메시지 }

// 기능 스위치(배포마다 켜고 끄는 #ifdef). 값은 on(기본) | off. get(name) → 문자열 | undefined
//   FEATURE_NOW_PLAYING  프로그램 이름(/api/nowplaying)
//   FEATURE_SONG_INFO    곡 정보(/api/song, 13개 채널). FEATURE_NOW_PLAYING이 꺼지면 함께 꺼진다
export function readFeatures(get) {
  const isOn = (name) => !/^(off|false|0)$/i.test(String(get(name) ?? '').trim());
  const nowPlaying = isOn('FEATURE_NOW_PLAYING');
  return { nowPlaying, song: nowPlaying && isOn('FEATURE_SONG_INFO') };
}
const ALL_FEATURES = readFeatures(() => undefined);
// 클라이언트에는 스트림 URL을 빼고 목록에 필요한 정보만 보낸다. 채널·권역 페이지(scripts/build-pages.js)도 이 목록으로 만든다.
// 클라이언트에는 스트림 URL을 빼고 목록에 필요한 정보만 보낸다.
export const stationList = STATIONS.map(({ id, name, desc, freq, group, regions, source, bora, video, meta, home, timetable }) => ({
  id,
  name,
  ...(desc && { desc }),
  ...(freq && { freq }),
  group,
  regions,
  hasBora: Boolean(bora),
  video: Boolean(video),
  hasNowPlaying: Boolean(meta),
  hasSong: hasSongInfo(meta),
  // 방송사가 http:// 주소만 주는 채널. HTTPS 페이지에서는 브라우저가 막는다(혼합 콘텐츠).
  httpOnly: typeof source === 'string' && source.startsWith('http://'),
  ...(home && { home }),
  ...(timetable && { timetable }),
}));
// 꺼진 기능은 목록에서도 false로 내린다(화면이 묻지 않게).
const stationListByFeatures = new Map(); // 'nowPlaying:song' → 목록
function stationListFor({ nowPlaying, song }) {
  const key = `${nowPlaying}:${song}`;
  if (!stationListByFeatures.has(key)) {
    stationListByFeatures.set(
      key,
      stationList.map((s) => ({ ...s, hasNowPlaying: nowPlaying && s.hasNowPlaying, hasSong: song && s.hasSong })),
    );
  }
  return stationListByFeatures.get(key);
}

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

// 영상(보이는 라디오, 영상 채널): 지금 나오는지 확인한 결과를 30초 재사용한다.
async function videoUrl(source, key, skipCache) {
  let result = skipCache ? undefined : videoCache.get(key);
  if (!result) {
    try {
      result = { url: await resolveVideoSource(source) };
    } catch (err) {
      if (!(err instanceof OffAirError)) throw err;
      result = { offAir: err.message };
    }
    videoCache.set(key, result);
  }
  if (result.offAir) throw new OffAirError(result.offAir);
  return result.url;
}

async function streamUrl(station, { bora, fresh }, { store, allowFresh }) {
  const source = bora ? station.bora : station.source;
  const key = `${station.id}:${bora ? 'bora' : 'radio'}`;

  if (bora || station.video) return videoUrl(source, key, fresh && (await allowFresh()));
  if (!isDynamic(source)) return resolveSource(source);

  const cached = await store.get(key);
  if (cached) {
    const refresh = fresh && Date.now() - cached.fetchedAt >= FRESH_MIN_INTERVAL_MS && (await allowFresh());
    if (!refresh) return cached.url;
  }
  const url = await resolveSource(source);
  const ttlMs = cacheTtlMs(source, url);
  if (ttlMs > 0) {
    const now = Date.now();
    await store.set(key, { url, fetchedAt: now, expiresAt: now + ttlMs }, ttlMs);
  }
  return url;
}

// KBS 지역국 주소는 Cloudflare 미국 데이터센터(LAX)에서 부르면 받지 못했다(2026-12-10, 본사 6개 채널은 받음).
// KBS API는 브라우저가 직접 불러도 되므로(CORS 허용), 실패하면 채널 코드를 알려 주어 브라우저가 대신 묻게 한다.
function directHint(source) {
  return source?.resolver === 'kbs' ? { direct: { kbs: source.code, index: source.index ?? 0 } } : {};
}

async function handleStream(id, params, env) {
  const station = findStation(id);
  if (!station) return json(404, { error: '없는 채널입니다.' });

  const bora = params.get('bora') === '1';
  if (bora && !station.bora) return json(400, { error: '보이는 라디오를 지원하지 않는 채널입니다.' });

  try {
    const url = await streamUrl(station, { bora, fresh: params.get('fresh') === '1' }, env);
    return json(200, { url });
  } catch (err) {
    if (err instanceof OffAirError) return json(503, { error: err.message, offAir: true });
    console.error(`[stream] ${id}${bora ? ' (bora)' : ''}: ${err.message}`);
    return json(502, { error: '스트림 주소를 가져오지 못했습니다.', ...directHint(bora ? station.bora : station.source) });
  }
}

function text(status, body) {
  return new Response(body, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}

// 새 탭에서 열 주소: 스트림 주소로 바로 넘긴다(302). HTTPS 페이지는 http:// 스트림을 재생할 수 없어서
// 그런 채널은 새 탭에서 이 주소를 연다. 화면이 주소를 먼저 받지 않아도 되므로 클릭 순간에 바로 열 수 있다
// (주소를 기다렸다 열면 팝업 차단에 걸릴 수 있다).
async function handleListen(id, env) {
  const station = findStation(id);
  if (!station) return text(404, '없는 채널입니다.');
  try {
    const url = await streamUrl(station, { bora: false, fresh: false }, env);
    return new Response(null, { status: 302, headers: { location: url, 'cache-control': 'no-store' } });
  } catch (err) {
    if (err instanceof OffAirError) return text(503, err.message);
    console.error(`[listen] ${id}: ${err.message}`);
    return text(502, '스트림 주소를 가져오지 못했습니다.');
  }
}

// 보이는 라디오가 지금 나오는지: true | false | null(해당 없음·확인 실패). 전환 버튼과 캐시를 함께 쓴다.
async function boraOnAir(station) {
  if (!station.bora) return null;
  try {
    await videoUrl(station.bora, `${station.id}:bora`, false);
    return true;
  } catch (err) {
    return err instanceof OffAirError ? false : null;
  }
}

async function handleNowPlaying(id) {
  const station = findStation(id);
  if (!station) return json(404, { error: '없는 채널입니다.' });
  try {
    const [info, bora] = await Promise.all([
      getNowPlaying(station.meta),
      boraOnAir(station),
    ]);
    return json(200, { ...info, bora });
  } catch (err) {
    console.error(`[nowplaying] ${id}: ${err.message}`);
    return json(502, { error: '방송 정보를 가져오지 못했습니다.' });
  }
}

async function handleSong(id) {
  const station = findStation(id);
  if (!station) return json(404, { error: '없는 채널입니다.' });
  if (!hasSongInfo(station.meta)) return json(404, { error: '이 채널은 곡 정보를 제공하지 않습니다.' });
  try {
    const song = await getSong(station.meta);
    return json(200, { song });
  } catch (err) {
    console.error(`[song] ${id}: ${err.message}`);
    return json(502, { error: '곡 정보를 가져오지 못했습니다.' });
  }
}

// /api/로 시작하지 않는 경로면 null을 돌려준다(정적 파일은 호출한 쪽이 처리한다).
export async function handleApi(request, { store, allowFresh = async () => true, features = ALL_FEATURES }) {
  const { pathname, searchParams } = new URL(request.url);
  if (!pathname.startsWith('/api/')) return null;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } });
  }

  if (pathname === '/api/stations') {
    return json(200, { regions: REGIONS, stations: stationListFor(features), features });
  }

  const streamMatch = pathname.match(/^\/api\/stream\/([\w-]+)$/);
  if (streamMatch) return handleStream(streamMatch[1], searchParams, { store, allowFresh });

  const listenMatch = pathname.match(/^\/api\/listen\/([\w-]+)$/);
  if (listenMatch) return handleListen(listenMatch[1], { store, allowFresh });

  const nowMatch = pathname.match(/^\/api\/nowplaying\/([\w-]+)$/);
  if (nowMatch) {
    // 꺼져 있으면 방송사에 묻지 않고, 그런 API가 없는 것처럼 답한다.
    if (!features.nowPlaying) return json(404, { error: '이 서버는 방송 정보를 제공하지 않습니다.' });
    return handleNowPlaying(nowMatch[1]);
  }

  const songMatch = pathname.match(/^\/api\/song\/([\w-]+)$/);
  if (songMatch) {
    if (!features.song) return json(404, { error: '이 서버는 곡 정보를 제공하지 않습니다.' });
    return handleSong(songMatch[1]);
  }

  return json(404, { error: '없는 API입니다.' });
}
