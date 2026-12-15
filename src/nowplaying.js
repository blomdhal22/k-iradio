// 지금 방송 중인 프로그램과 곡 정보
//
// 채널의 meta가 { provider: '<이름>', ...옵션 } 형식이다.
// 결과: { program: { title, host, start, end, secondsLeft } | null, song: string | null }
//   host         진행자 | null
//   start, end   KST 'HH:MM'
//   secondsLeft  끝날 때까지 남은 초. 끝났으면 0, 모르면 null
//   song         방금 나온 곡 '제목 - 가수'. MBC 본사만, withSong일 때만
//
// 방송사 API 응답은 짧게 캐시해서, 여러 사람이 같은 채널을 들어도 방송사에 요청이 몰리지 않게 한다.

import { TtlCache } from './cache.js';
import { fetchText, kstParts, cbsTodaySchedule, mbcCurrentBora } from './resolvers.js';
import { programAt, scheduleProgram } from './schedule.js';

const responseCache = new Map(); // ttlMs → TtlCache

// parse(응답 본문)의 결과를 캐시한다.
async function cached(url, ttlMs, parse) {
  if (!responseCache.has(ttlMs)) responseCache.set(ttlMs, new TtlCache(ttlMs));
  const cache = responseCache.get(ttlMs);
  const hit = cache.get(url);
  if (hit) return hit;
  const value = parse(await fetchText(url));
  cache.set(url, value);
  return value;
}

// JSONP(cb(...))도 받는다.
const cachedJson = (url, ttlMs) =>
  cached(url, ttlMs, (text) => JSON.parse(text.trim().replace(/^[\w$]+\(([\s\S]*)\);?$/, '$1')));

// '14000000'(HHMMSSff) 또는 '1400' → '14:00'
const toHhmm = (t) => (t ? `${t.slice(0, 2)}:${t.slice(2, 4)}` : null);

const DAY_SEC = 24 * 60 * 60;
const mod = (n) => ((n % DAY_SEC) + DAY_SEC) % DAY_SEC;
// 'HH:MM' → 자정부터 지난 초. 24시 이상('25:00')도 받는다.
function toSec(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm ?? '');
  return m ? (Number(m[1]) * 60 + Number(m[2])) * 60 : null;
}

// 끝날 때까지 남은 초. 끝났으면 0, 모르면 null. 자정을 넘겨도('23:00'~'01:00', '25:00') 된다.
export function secondsLeft({ start, end }, now = new Date()) {
  const e = toSec(end);
  if (e === null) return null;
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const nowSec = kst.getUTCHours() * 3600 + kst.getUTCMinutes() * 60 + kst.getUTCSeconds();
  const s = toSec(start);
  if (s === null) {
    const left = mod(e - nowSec);
    return left > DAY_SEC / 2 ? 0 : left; // 12시간 넘게 남았으면 방금 끝난 것
  }
  const length = mod(e - s);
  if (length === 0) return null;
  const elapsed = mod(nowSec - s);
  return elapsed >= length ? 0 : length - elapsed;
}

export const hasSongInfo = (meta) => meta?.provider === 'mbc';

// 곡 정보가 이보다 오래됐으면 지금 나오는 곡이 아니라고 보고 숨긴다.
const SONG_MAX_AGE_MS = 10 * 60 * 1000;

const PROVIDERS = {
  // KBS: 채널 코드와 지역국 코드(본사 00)로 지금 프로그램을 준다.
  async kbs({ code, local }) {
    const json = await cachedJson(
      `https://static.api.kbs.co.kr/mediafactory/v1/schedule/onair_now?rtype=json&local_station_code=${local}&channel_code=${code}`,
      60_000,
    );
    const p = json?.[0]?.schedules?.[0];
    if (!p?.program_title) return {};
    return {
      program: {
        title: p.program_title,
        host: p.program_actor || null,
        start: toHhmm(p.service_start_time),
        end: toHhmm(p.service_end_time),
      },
    };
  },

  // MBC 본사: 주간 편성표(요일·시각)에서 프로그램을, 곡 API에서 방금 나온 곡을 찾는다.
  // channel = STFM | FM4U | CHAM
  async mbc({ channel, withSong }) {
    const [schedule, songs] = await Promise.all([
      cachedJson('https://miniapi.imbc.com/Schedule/schedulelist', 60 * 60_000),
      withSong ? cachedJson('https://miniapi.imbc.com/music/somitem?rtype=jsonp&callback=cb', 20_000) : [],
    ]);
    const { day, hhmm } = kstParts();
    const now = hhmm.replace(':', '');
    const p = schedule.find((item) => {
      if (item.Channel !== channel || item.LiveDays !== day) return false;
      const end = item.EndTime <= item.StartTime ? '2400' : item.EndTime; // 자정을 넘기는 프로그램
      return item.StartTime <= now && now < end;
    });

    const s = songs.find((item) => item.Channel === channel);
    const songAge = s ? Date.now() - new Date(`${s.RegDate.replace(' ', 'T')}+09:00`).getTime() : Infinity;

    return {
      program: p && { title: p.ProgramTitle?.trim(), host: null, start: toHhmm(p.StartTime), end: toHhmm(p.EndTime) },
      song: songAge <= SONG_MAX_AGE_MS ? s.SomItem.replace(/^♬\s*/, '').trim() || null : null,
    };
  },

  // 홈페이지·앱의 편성표. format·url·body·channel은 schedule.js 참고
  async schedule({ format, url, body, channel }) {
    const program = await scheduleProgram(format, url, { body, channel });
    return program ? { program } : {};
  },

  // MBC 보이는 라디오: 지금 영상이 나가는 프로그램
  async mbcBora() {
    const now = await mbcCurrentBora();
    if (!now) return {};
    return { program: { title: `${now.title?.trim()} (${now.channelName})`, host: null, start: now.start, end: now.end } };
  },

  // SBS: 온에어 API의 지금 프로그램. channel = S07(파워) | S08(러브) | S19(고릴라M)
  // guest_name은 그날 출연자라 진행자로 쓰지 않는다.
  async sbs({ channel }) {
    const json = await cachedJson(
      `https://apis.sbs.co.kr/play-api/1.0/onair/channel/${channel}?v_type=2&platform=pcweb&protocol=hls&ssl=Y`,
      60_000,
    );
    const info = json?.onair?.info;
    if (!info?.title) return {};
    return {
      program: {
        title: info.title,
        host: null,
        start: info.starttime || null,
        end: info.endtime || null,
      },
    };
  },

  // TBN: 실시간 듣기 페이지에 나오는 지금 프로그램. area = TBN 지역 코드(area_code)
  // 'MC : 황순유 │ 방송시간 : 09:00 ~ 10:55'. 진행자가 없으면 'MC : ' 뒤가 비어 있다.
  async tbn({ area }) {
    const program = await cached(`https://www.tbn.or.kr/onair/tbnlive.tbn?area_code=${area}`, 60_000, (html) => {
      const title = html.match(/<b id="forumName">([^<]*)<\/b>/)?.[1].trim();
      const info = html.match(/<span id="mcInfo"[^>]*>([^<]*)<\/span>/)?.[1] ?? '';
      const time = info.match(/(\d{1,2}):(\d{2})\s*~\s*(\d{1,2}):(\d{2})/);
      if (!title || !time) return null;
      const hhmm = (h, m) => `${String(h % 24).padStart(2, '0')}:${m}`; // '24:00' → '00:00'
      return {
        title,
        host: info.match(/MC :([^│]*)/)?.[1].trim() || null,
        start: hhmm(Number(time[1]), time[2]),
        end: hhmm(Number(time[3]), time[4]),
      };
    });
    return program ? { program } : {};
  },

  // FEBC: 실시간 듣기 플레이어가 부르는 지금 프로그램 API. channel = 플레이어의 channelId
  // mcName은 진행자, 설교 시간에는 '새문안교회 이상학 담임목사'처럼 설교자다.
  async febc({ channel }) {
    const p = await cachedJson(`https://seoul.febc.net/api/stream/current?channelId=${channel}`, 60_000);
    if (!p?.title) return {};
    return { program: { title: p.title.trim(), host: p.mcName?.trim() || null, start: p.startTime || null, end: p.endTime || null } };
  },

  // CBS: 하루치 편성표(보이는 라디오와 같은 것)에서 지금 프로그램을 찾는다. channel = fm | musicfm | joy4u
  async cbs({ channel }) {
    const items = ((await cbsTodaySchedule())[channel] ?? []).map((p) => ({
      time: p.startTime,
      end: p.endTime === '23:59' ? '24:00' : p.endTime, // 하루의 끝을 23:59로 적는다.
      title: p.program?.name ?? p.name,
      host: p.mc || null,
    }));
    const program = programAt(items, 0, kstParts().hhmm);
    return program ? { program } : {};
  },
};

// withSong: 곡 정보도 줄지(FEATURE_SONG_INFO)
export async function getNowPlaying(meta, { withSong = true } = {}) {
  const provider = PROVIDERS[meta?.provider];
  if (!provider) return { program: null, song: null };
  const { program = null, song = null } = await provider({ ...meta, withSong });
  return {
    program: program && {
      ...program,
      host: program.host && program.title?.includes(program.host) ? null : program.host, // 제목에 이미 있으면 뺀다
      secondsLeft: secondsLeft(program),
    },
    song: withSong ? song : null,
  };
}
