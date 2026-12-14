// 지역 방송사 홈페이지의 라디오 편성표에서 지금 프로그램을 찾는다.
//
// scheduleProgram(format, urlTemplate[, now]) → { title, host, start, end } | null
// programAt(items, dayStart, hhmm) → 같은 결과. 이미 받은 편성표 항목(buildPrograms 입력 형식)에서 찾는다.
//   format       FORMATS의 키
//   urlTemplate  편성표 주소. {date}(YYYY-MM-DD), {ymd}(YYYYMMDD), {y}·{m}·{d}(0 없이), {weekday}(1=월 … 7=일)
//   start, end   KST 'HH:MM'. 끝 시각은 다음 프로그램의 시작 시각이다.

import { TtlCache } from './cache.js';
import { fetchText } from './resolvers.js';

const DAY_MIN = 24 * 60;
const SHORT_MIN = 5; // 이 길이(분) 이하 토막(매시 뉴스 등)은 프로그램으로 치지 않는다.
const LAST_MAX_MIN = 120; // 끝 시각이 없는 마지막 항목의 최대 길이. 새벽이 빠진 편성표(춘천)가 있다.
const OFF_AIR = /정파\d*$/; // 방송을 쉬는 시간. 앞 프로그램의 끝으로만 쓴다.

const decodeEntities = (s) =>
  s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

// 같은 프로그램의 '1,2부'·'(3부)'를 하나로 보도록 부 표시를 뗀다('(1부)(재)' → '(재)').
const cleanTitle = (s) =>
  decodeEntities(s)
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\s*\(?\d+(,\d+)*부\)?(?=(\(재\))?$)/, '');

const json = (text) => JSON.parse(text.trim());
const hhmm = (s) => `${s.slice(0, 2)}:${s.slice(2, 4)}`; // '1430' → '14:30'

// BIS 편성 서버(KNN). 날짜별, 05:00~29:00, 끝 시각 있음
const bis = (text) =>
  (json(text).resultData ?? []).map((x) => ({
    time: hhmm(x.schStartTime),
    end: hhmm(x.schEndTime),
    title: decodeURIComponent(x.schKnm.replace(/\+/g, ' ')),
  }));

// 각 형식: parse(text, { date }) → [{ time: 'HH:MM', end?, title, host? }], dayStart: 편성표 하루가 시작하는 시각(분)
// 시각은 24시를 넘을 수 있다('25:00').
const FORMATS = {
  // 지역 MBC 제주·여수·대전·광주·목포(같은 CMS). 날짜별, 05:00~다음 날 05:00
  cms: {
    dayStart: 5 * 60,
    parse: (html) =>
      [...html.matchAll(/<li class="order\d*">([\s\S]*?)<\/li>/g)].flatMap(([, block]) => {
        const time = block.match(/<strong>\s*(\d{2}:\d{2})\s*<\/strong>/)?.[1];
        const title = block.match(/<p>([^<]*)<\/p>/)?.[1];
        return time && title ? [{ time, title }] : [];
      }),
  },
  // 포항MBC. 날짜별, 05:00~
  pohang: {
    dayStart: 5 * 60,
    parse: (html) =>
      [...html.matchAll(/<td class="time">\s*(\d{2}:\d{2})\s*<\/td>\s*<td class="left">([^<]*)([\s\S]*?)<\/td>/g)]
        .map(([, time, title, rest]) => ({ time, title, host: rest.match(/<div[^>]*>([^<]+)<\/div>/)?.[1].trim() || null })),
  },
  // 춘천MBC. 날짜별, 05:00~. 시각은 'HH시 MM분'
  chuncheon: {
    dayStart: 5 * 60,
    parse: (html) =>
      [...html.matchAll(/<i>(\d{2})시 (\d{2})분<\/i>[\s\S]*?<div class="title-wrap">([^<]*)/g)]
        .map(([, hh, mm, title]) => ({ time: `${hh}:${mm}`, title })),
  },
  // 강원영동MBC. 요일별, 00:00~24:00
  gangneung: {
    dayStart: 0,
    parse: (html) =>
      [...html.matchAll(/<td class="first">\s*(\d{2}:\d{2})\s*<\/td>\s*<td>([^<]*)<\/td>/g)]
        .map(([, time, title]) => ({ time, title })),
  },
  bis: { dayStart: 5 * 60, parse: bis },
  // CJB. 날짜별 JSON, 05:00~29:00
  cjb: {
    dayStart: 5 * 60,
    parse: (text) => json(text).map((x) => ({ time: hhmm(x.sch_start_time), end: hhmm(x.sch_end_time), title: x.sch_knm })),
  },
  // UBC. 날짜별 JSON(실제로는 평일·일요일 고정표), 00:00~24:00
  ubc: {
    dayStart: 0,
    parse: (text) => json(text).items.map((x) => ({ time: x.start_time, end: x.end_time, title: x.title })),
  },
  // JIBS. 날짜별 JSON, 05:00~다음 날 05:00
  jibs: {
    dayStart: 5 * 60,
    parse: (text) => json(text).schedule.map((x) => ({ time: x.start_time, end: x.end_time, title: x.title })),
  },
  // KBC. 한 주(일~토)가 한 페이지. 날짜 'MM.DD' 순서대로 하루씩, 05:00~28:00
  kbc: {
    dayStart: 5 * 60,
    parse: (html, { date }) => {
      const days = [...html.matchAll(/<div class="date">([\d.]+)<\/div>/g)].map(([, md]) => md);
      const day = html.split('<div class="slide time_table">').slice(1)[days.indexOf(date.slice(5).replace('-', '.'))];
      return [...(day ?? '').matchAll(/<div class="airtime">([^<]*)<\/div>[\s\S]*?<div class="text_box box1">\s*<div class="title">([^<]*)<\/div>/g)]
        .map(([, time, title]) => ({ time, title }));
    },
  },
  // TJB. 오늘만, 05:00~. 자정 뒤 시각이 '00:00'·'25:00'처럼 섞여 있다.
  tjb: {
    dayStart: 5 * 60,
    parse: (html) =>
      [...html.matchAll(/<td class="time">\s*(\d{2}:\d{2})\s*<\/td>[\s\S]*?<td class="program">([^<]*)<\/td>/g)]
        .map(([, time, title]) => ({ time, title })),
  },
  // EBS FM·반디. 오늘만 JSON, 05:00~28:46, 끝 시각 있음. 다른 날 목록이면 버린다.
  ebs: {
    dayStart: 5 * 60,
    parse: (text, { date }) =>
      json(text).program
        .filter((x) => x.onairDate === date.replaceAll('-', ''))
        .map((x) => ({ time: x.start, end: x.end, title: x.title })),
  },
  // CBS 지역국(CBS 앱 API). 요일별 고정표, 00:00~24:00, 끝 시각 있음. 시각은 정수 HHMM, 하루의 끝은 2359
  cbsApp: {
    dayStart: 0,
    parse: (text) =>
      json(text).ProgSchedule.map((x) => ({
        time: hhmm(String(x.start).padStart(4, '0')),
        end: x.end === 2359 ? '24:00' : hhmm(String(x.end).padStart(4, '0')),
        title: x.pname,
      })),
  },
  // TBC. 날짜별, 05:00~28:00
  tbc: {
    dayStart: 5 * 60,
    parse: (html) =>
      [...html.matchAll(/<td scope="col" class="[^"]*">(\d{2}:\d{2})<\/td><td scope="col"[^>]*>([^<]*)/g)]
        .map(([, time, title]) => ({ time, title })),
  },
};

const toMin = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
const toHhmm = (min) => {
  const m = ((min % DAY_MIN) + DAY_MIN) % DAY_MIN;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

// 편성표 항목 → 시간순 [{ start, end, title, host }](분, dayStart 기준으로 이어짐).
// 끝 시각은 다음 항목의 시작(편성표에 끝 시각이 있으면 그보다 늦지 않게).
// 짧은 토막은 앞 프로그램에 붙이고(맨 앞이면 다음 프로그램에), 같은 제목이 이어지면 합친다.
export function buildPrograms(items, dayStart) {
  const sorted = items
    .map(({ time, end, title, host = null }) => {
      let start = toMin(time);
      if (start < dayStart) start += DAY_MIN;
      let last = end ? toMin(end) : null;
      while (last !== null && last <= start) last += DAY_MIN;
      return { start, last, title: cleanTitle(title), host };
    })
    .filter((p) => p.title)
    .sort((a, b) => a.start - b.start)
    .filter((p, i, list) => i === 0 || p.start !== list[i - 1].start);
  sorted.forEach((p, i) => {
    const next = sorted[i + 1]?.start;
    p.end = Math.min(next ?? dayStart + DAY_MIN, p.last ?? next ?? p.start + LAST_MAX_MIN);
  });

  const merged = [];
  for (const { last, ...p } of sorted.filter((p) => !OFF_AIR.test(p.title))) {
    const prev = merged.at(-1);
    if (prev && prev.end === p.start && (p.end - p.start <= SHORT_MIN || p.title === prev.title)) {
      prev.end = p.end;
    } else if (prev && prev.end === p.start && prev.end - prev.start <= SHORT_MIN && merged.length === 1) {
      merged[0] = { ...p, start: prev.start };
    } else {
      merged.push(p);
    }
  }
  return merged;
}

// 지금(KST) 볼 편성표의 날짜와, 그 편성표 하루 안에서의 분
function kstSlot(now, dayStart) {
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  let min = kst.getUTCHours() * 60 + kst.getUTCMinutes();
  if (min < dayStart) {
    kst.setUTCDate(kst.getUTCDate() - 1); // 새벽은 전날 편성표에 있다.
    min += DAY_MIN;
  }
  return { kst, date: kst.toISOString().slice(0, 10), min };
}

const fillUrl = (template, { kst, date }) =>
  template
    .replace('{date}', date)
    .replace('{ymd}', date.replaceAll('-', ''))
    .replace('{y}', kst.getUTCFullYear())
    .replace('{m}', kst.getUTCMonth() + 1)
    .replace('{d}', kst.getUTCDate())
    .replace('{weekday}', kst.getUTCDay() || 7);

const toResult = (p) => (p ? { title: p.title, host: p.host, start: toHhmm(p.start), end: toHhmm(p.end) } : null);
const findAt = (programs, min) => programs.find(({ start, end }) => start <= min && min < end);

export function programAt(items, dayStart, hhmm) {
  let min = toMin(hhmm);
  if (min < dayStart) min += DAY_MIN;
  return toResult(findAt(buildPrograms(items, dayStart), min));
}

const scheduleCache = new TtlCache(60 * 60 * 1000); // 주소·날짜 → 프로그램 목록
const EMPTY_CACHE_MS = 10 * 60 * 1000; // 아직 안 올라온 편성표(빈 목록)는 짧게

export async function scheduleProgram(format, urlTemplate, now = new Date()) {
  const { parse, dayStart } = FORMATS[format];
  const slot = kstSlot(now, dayStart);
  const url = fillUrl(urlTemplate, slot);
  const key = `${url}|${slot.date}`; // 날짜가 없는 주소(TJB)도 날마다 새로 읽는다.

  let programs = scheduleCache.get(key);
  if (!programs) {
    programs = buildPrograms(parse(await fetchText(url), slot), dayStart);
    scheduleCache.set(key, programs, programs.length ? undefined : EMPTY_CACHE_MS);
  }
  return toResult(findAt(programs, slot.min));
}
