// 지금 나오는 곡 (doc/06 §10.1, doc/05 §3.1, doc/04 ADR-33)
// 순수 함수: 네트워크 없이 시험할 수 있다.

import { cachedJson } from './nowplaying.js';

// 방송사 응답 캐시, 곡이 끝난 뒤 여유(HLS 지연), MBC 곡 등록 뒤 지금 곡으로 보는 시간
export const SONG_CACHE_MS = 10_000;
export const SONG_GRACE_SEC = 60;
export const MBC_SONG_MAX_AGE_MS = 10 * 60_000;

// meta가 곡 정보를 주는 채널인지
// 받는 것: meta 객체 | undefined
// 돌려주는 것: boolean
export function hasSongInfo(meta) {
  if (!meta) return false;
  const p = meta.provider;
  if (p === 'mbc') return meta.channel === 'STFM' || meta.channel === 'FM4U';
  if (p === 'sbs') return meta.channel === 'S07' || meta.channel === 'S08' || meta.channel === 'S19';
  if (p === 'kbs') return meta.local === '00' && (meta.code === '21' || meta.code === '22' || meta.code === '23' || meta.code === '25' || meta.code === '26');
  if (p === 'cbs') return meta.channel === 'fm' || meta.channel === 'musicfm' || meta.channel === 'joy4u';
  return false;
}

// v가 문자열이면.trim(), 아니면 빈 문자열
function str(v) {
  return typeof v === 'string' ? v.trim() : '';
}

// v를 KST 밀리초 Epoch으로. 14자리 숫자가 아니면 NaN
function kstMs(v) {
  const s = String(v ?? '').replace(/[^0-9]/g, '');
  if (/^[0-9]{14}$/.test(s) === false) return NaN;
  const y = Number(s.slice(0, 4));
  const m = Number(s.slice(4, 6));
  const d = Number(s.slice(6, 8));
  const H = Number(s.slice(8, 10));
  const M = Number(s.slice(10, 12));
  const sec = Number(s.slice(12, 14));
  return Date.UTC(y, m - 1, d, H, M, sec) - 9 * 3600_000;
}

// title과 artist에서 보이는 곡 텍스트. 제목이 비면 null
function songText(title, artist) {
  const t = str(title);
  if (t === '') return null;
  const a = str(artist);
  return a ? `${t} - ${a}` : t;
}

// MBC 응답에서 지금 곡 → string | null
export function mbcSong(items, channel, now = new Date()) {
  if (!Array.isArray(items)) return null;
  const item = items.find((i) => i?.Channel === channel);
  if (!item) return null;
  const age = now.getTime() - kstMs(item.RegDate);
  if (!(age <= MBC_SONG_MAX_AGE_MS)) return null;
  let s = str(item.SomItem);
  if (s.startsWith('♬')) s = s.slice(1);
  return s.trim() || null;
}

// SBS 응답에서 지금 곡 → string | null
export function sbsSong(json, now = new Date()) {
  const playlist = json?.data?.playlist;
  const list = Array.isArray(playlist) ? playlist : [playlist];
  for (const item of list) {
    if (!item || typeof item !== 'object' || item.DISPLAY_YN === 'N') continue;
    const limit = kstMs(item.END_TIME) + SONG_GRACE_SEC * 1000;
    if (!(now.getTime() <= limit)) continue;
    return songText(item.SONG_TITLE, item.ARTIST_NAME);
  }
  return null;
}

// KBS 응답에서 지금 곡 → string | null
export function kbsSong(json, now = new Date()) {
  const item = Array.isArray(json?.items) ? json.items[0] : null;
  if (!item || typeof item !== 'object') return null;
  const limit = kstMs(item.timestamp) + (parseFloat(item.duration) + SONG_GRACE_SEC) * 1000;
  if (!(now.getTime() <= limit)) return null;
  return songText(item.song_title, item.artist);
}

// CBS 응답에서 지금 곡 → string | null
export function cbsSong(json) {
  return str(json?.TITLE) || null;
}

// getSong: meta가 곡 정보 제공 채널이면 방송사에 묻고, 아니면 null
// 받는 것: meta 객체, now Date
// 돌려주는 것: Promise<string | null>
export async function getSong(meta, now = new Date()) {
  if (!hasSongInfo(meta)) return null;
  const p = meta.provider;
  let result = null;
  if (p === 'mbc') {
    const url = 'https://miniapi.imbc.com/music/somitem?rtype=jsonp&callback=cb';
    const data = await cachedJson(url, SONG_CACHE_MS);
    result = mbcSong(data, meta.channel, now);
  } else if (p === 'sbs') {
    const slugs = { S07: 'powerfm', S08: 'lovefm', S19: 'gorealram' };
    const slug = slugs[meta.channel];
    if (slug) {
      const url = `https://gorealrainteraction.radio.sbs.co.kr/simple/${slug}`;
      const data = await cachedJson(url, SONG_CACHE_MS);
      result = sbsSong(data, now);
    }
  } else if (p === 'kbs') {
    const onairUrl = `https://static.api.kbs.co.kr/mediafactory/v1/schedule/onair_now?rtype=json&local_station_code=${meta.local}&channel_code=${meta.code}`;
    const onair = await cachedJson(onairUrl, 60_000);
    const pc = onair?.[0]?.schedules?.[0]?.program_code;
    if (!pc) return null;
    const songUrl = `https://kong2017.kbs.co.kr/api/mobile/select_song_list?rtype=json&program_code=${pc}`;
    const data = await cachedJson(songUrl, SONG_CACHE_MS);
    result = kbsSong(data, now);
  } else if (p === 'cbs') {
    const n = meta.channel === 'fm' ? 1 : meta.channel === 'musicfm' ? 0 : 2;
    const url = `https://appradio.cbs.co.kr/50/01/InfoCache_OnAirSong.asp?ch=${n}`;
    const data = await cachedJson(url, SONG_CACHE_MS);
    result = cbsSong(data);
  }
  return result;
}
