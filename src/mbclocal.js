// 지역 MBC 라디오 편성표(홈페이지 HTML)에서 지금 프로그램을 찾는다.
//
// mbcLocalProgram(format, urlTemplate[, now]) → { title, host, start, end } | null
//   format       FORMATS의 키
//   urlTemplate  {date}(YYYY-MM-DD) 또는 {weekday}(1=월 … 7=일)를 넣을 주소
//   start, end   KST 'HH:MM'. 끝 시각은 다음 프로그램의 시작 시각이다.

import { TtlCache } from './cache.js';
import { fetchText } from './resolvers.js';

const DAY_MIN = 24 * 60;
const SHORT_MIN = 5; // 이 길이(분) 이하 토막(매시 뉴스 등)은 프로그램으로 치지 않는다.
const LAST_MAX_MIN = 120; // 마지막 항목의 최대 길이. 새벽이 빠진 편성표(춘천)가 있다.

const decodeEntities = (s) =>
  s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

// 같은 프로그램의 '1,2부'·'3,4부'를 하나로 보도록 부 표시를 뗀다.
const cleanTitle = (s) =>
  decodeEntities(s)
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\s*\(?\d+(,\d+)*부\)?$/, '');

// 각 형식: parse(html) → [{ time: 'HH:MM', title, host? }], dayStart: 편성표 하루가 시작하는 시각(분)
const FORMATS = {
  // 제주·여수·대전·광주·목포(같은 CMS). 날짜별, 05:00~다음 날 05:00
  cms: {
    dayStart: 5 * 60,
    parse: (html) =>
      [...html.matchAll(/<li class="order\d*">([\s\S]*?)<\/li>/g)].flatMap(([, block]) => {
        const time = block.match(/<strong>\s*(\d{2}:\d{2})\s*<\/strong>/)?.[1];
        const title = block.match(/<p>([^<]*)<\/p>/)?.[1];
        return time && title ? [{ time, title }] : [];
      }),
  },
  // 포항. 날짜별, 05:00~
  pohang: {
    dayStart: 5 * 60,
    parse: (html) =>
      [...html.matchAll(/<td class="time">\s*(\d{2}:\d{2})\s*<\/td>\s*<td class="left">([^<]*)([\s\S]*?)<\/td>/g)]
        .map(([, time, title, rest]) => ({ time, title, host: rest.match(/<div[^>]*>([^<]+)<\/div>/)?.[1].trim() || null })),
  },
  // 춘천. 날짜별, 05:00~. 시각은 'HH시 MM분'
  chuncheon: {
    dayStart: 5 * 60,
    parse: (html) =>
      [...html.matchAll(/<i>(\d{2})시 (\d{2})분<\/i>[\s\S]*?<div class="title-wrap">([^<]*)/g)]
        .map(([, hh, mm, title]) => ({ time: `${hh}:${mm}`, title })),
  },
  // 강원영동. 요일별, 00:00~24:00
  gangneung: {
    dayStart: 0,
    parse: (html) =>
      [...html.matchAll(/<td class="first">\s*(\d{2}:\d{2})\s*<\/td>\s*<td>([^<]*)<\/td>/g)]
        .map(([, time, title]) => ({ time, title })),
  },
};

const toMin = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const toHhmm = (min) => {
  const m = ((min % DAY_MIN) + DAY_MIN) % DAY_MIN;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

// 편성표 항목 → 시간순 [{ start, end, title, host }](분, dayStart 기준으로 이어짐).
// 짧은 토막은 앞 프로그램에 붙이고(맨 앞이면 다음 프로그램에), 같은 제목이 이어지면 합친다.
export function buildPrograms(items, dayStart) {
  const sorted = items
    .map(({ time, title, host = null }) => {
      const t = toMin(time);
      return { start: t < dayStart ? t + DAY_MIN : t, title: cleanTitle(title), host };
    })
    .filter((p) => p.title)
    .sort((a, b) => a.start - b.start)
    .filter((p, i, list) => i === 0 || p.start !== list[i - 1].start);
  sorted.forEach((p, i) => (p.end = sorted[i + 1]?.start ?? Math.min(dayStart + DAY_MIN, p.start + LAST_MAX_MIN)));

  const merged = [];
  for (const p of sorted) {
    const prev = merged.at(-1);
    if (prev && (p.end - p.start <= SHORT_MIN || p.title === prev.title)) {
      prev.end = p.end;
    } else if (prev && prev.end - prev.start <= SHORT_MIN && merged.length === 1) {
      merged[0] = { ...p, start: prev.start };
    } else {
      merged.push({ ...p });
    }
  }
  return merged;
}

// 지금(KST) 볼 편성표의 날짜·요일과, 그 편성표 하루 안에서의 분
function kstSlot(now, dayStart) {
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  let min = kst.getUTCHours() * 60 + kst.getUTCMinutes();
  if (min < dayStart) {
    kst.setUTCDate(kst.getUTCDate() - 1); // 새벽은 전날 편성표에 있다.
    min += DAY_MIN;
  }
  return {
    date: kst.toISOString().slice(0, 10),
    weekday: kst.getUTCDay() || 7,
    min,
  };
}

const scheduleCache = new TtlCache(60 * 60 * 1000); // 주소 → 프로그램 목록
const EMPTY_CACHE_MS = 10 * 60 * 1000; // 아직 안 올라온 편성표(빈 목록)는 짧게

export async function mbcLocalProgram(format, urlTemplate, now = new Date()) {
  const { parse, dayStart } = FORMATS[format];
  const { date, weekday, min } = kstSlot(now, dayStart);
  const url = urlTemplate.replace('{date}', date).replace('{weekday}', weekday);

  let programs = scheduleCache.get(url);
  if (!programs) {
    programs = buildPrograms(parse(await fetchText(url)), dayStart);
    scheduleCache.set(url, programs, programs.length ? undefined : EMPTY_CACHE_MS);
  }
  const p = programs.find(({ start, end }) => start <= min && min < end);
  return p ? { title: p.title, host: p.host, start: toHhmm(p.start), end: toHhmm(p.end) } : null;
}
