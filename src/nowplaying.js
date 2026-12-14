// 지금 방송 중인 프로그램과 곡 정보
//
// 채널의 meta가 { provider: '<이름>', ...옵션 } 형식이다.
// 결과: { program: { title, host, start, end, secondsLeft } | null, song: string | null }
//   host         진행자(없으면 null), start·end는 KST 'HH:MM'
//   secondsLeft  프로그램이 끝날 때까지 남은 초(서버 시계 기준). 이미 끝났으면 0, 끝 시각을 모르면 null.
//                화면은 이 시간이 지나면 다음 프로그램을 묻는다(주기적으로 묻지 않는다).
//   song         방금 나온 곡 '제목 - 가수'. 곡 정보를 주는 방송사(MBC)만, 곡 정보 스위치가 켜졌을 때만
// (/api/nowplaying 응답에는 api.js가 보이는 라디오가 지금 나오는지(bora)를 덧붙인다.)
//
// 방송사 API 응답은 짧게 캐시해서, 여러 사람이 같은 채널을 들어도 방송사에 요청이 몰리지 않게 한다.

import { TtlCache } from './cache.js';
import { fetchText, kstParts, cbsTodaySchedule, mbcCurrentBora } from './resolvers.js';

const responseCache = new Map(); // ttlMs → TtlCache

async function cachedJson(url, ttlMs) {
  if (!responseCache.has(ttlMs)) responseCache.set(ttlMs, new TtlCache(ttlMs));
  const cache = responseCache.get(ttlMs);
  const hit = cache.get(url);
  if (hit) return hit;
  const text = await fetchText(url);
  // JSONP(cb(...))도 받는다.
  const json = JSON.parse(text.trim().replace(/^[\w$]+\(([\s\S]*)\);?$/, '$1'));
  cache.set(url, json);
  return json;
}

// '14000000'(HHMMSSff) 또는 '1400' → '14:00'
const toHhmm = (t) => (t ? `${t.slice(0, 2)}:${t.slice(2, 4)}` : null);

const DAY_SEC = 24 * 60 * 60;
const mod = (n) => ((n % DAY_SEC) + DAY_SEC) % DAY_SEC;
// 'HH:MM' → 자정부터 지난 초. 24시 이상('25:00')도 받는다.
function toSec(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm ?? '');
  return m ? (Number(m[1]) * 60 + Number(m[2])) * 60 : null;
}

// 프로그램이 끝날 때까지 남은 초. 이미 끝났으면 0, 끝 시각을 모르면 null.
// 자정을 넘기는 프로그램(23:00~01:00, 또는 끝 시각 '25:00')도 하루를 한 바퀴로 보고 계산한다.
export function secondsLeft({ start, end }, now = new Date()) {
  const e = toSec(end);
  if (e === null) return null;
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const nowSec = kst.getUTCHours() * 3600 + kst.getUTCMinutes() * 60 + kst.getUTCSeconds();
  const s = toSec(start);
  if (s === null) {
    const left = mod(e - nowSec);
    return left > DAY_SEC / 2 ? 0 : left; // 12시간 넘게 남았다면 끝 시각이 방금 지난 것이다.
  }
  const length = mod(e - s);
  if (length === 0) return null; // 시작과 끝이 같으면 시각을 믿을 수 없다.
  const elapsed = mod(nowSec - s);
  return elapsed >= length ? 0 : length - elapsed;
}

// 곡 정보를 주는 채널인지(지금은 MBC 본사 3채널)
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
  // channel = STFM | FM4U | CHAM. 곡 정보 스위치가 꺼져 있으면(withSong=false) 곡 API는 부르지 않는다.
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
      // 제목 끝에 공백이 붙어 오기도 한다('정오의 희망곡 ').
      program: p && { title: p.ProgramTitle?.trim(), host: null, start: toHhmm(p.StartTime), end: toHhmm(p.EndTime) },
      song: songAge <= SONG_MAX_AGE_MS ? s.SomItem.replace(/^♬\s*/, '').trim() || null : null,
    };
  },

  // MBC 보이는 라디오: 지금 영상이 나가는 프로그램
  async mbcBora() {
    const now = await mbcCurrentBora();
    if (!now) return {};
    return { program: { title: `${now.title?.trim()} (${now.channelName})`, host: null, start: now.start, end: now.end } };
  },

  // SBS: 온에어 API가 지금 프로그램과 진행자를 준다. channel = S07(파워) | S08(러브) | S19(고릴라디오M)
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
        host: info.guest_name?.replace(/^DJ\s*/, '') || null,
        start: info.starttime || null,
        end: info.endtime || null,
      },
    };
  },

  // CBS: 하루치 편성표(보이는 라디오와 같은 것)에서 지금 프로그램을 찾는다. channel = fm | musicfm | joy4u
  async cbs({ channel }) {
    const schedule = await cbsTodaySchedule();
    const { hhmm } = kstParts();
    const p = schedule[channel]?.find((item) => item.startTime <= hhmm && hhmm < item.endTime);
    if (!p) return {};
    return {
      program: { title: p.program?.name ?? p.name, host: p.mc || null, start: p.startTime, end: p.endTime },
    };
  },
};

// withSong: 곡 정보도 줄지(기능 스위치 FEATURE_SONG_INFO)
export async function getNowPlaying(meta, { withSong = true } = {}) {
  const provider = PROVIDERS[meta?.provider];
  if (!provider) return { program: null, song: null };
  const { program = null, song = null } = await provider({ ...meta, withSong });
  return {
    program: program && { ...program, secondsLeft: secondsLeft(program) },
    song: withSong ? song : null,
  };
}
