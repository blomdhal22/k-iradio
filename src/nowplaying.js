// 지금 방송 중인 프로그램과 곡 정보
//
// 채널의 meta가 { provider: '<이름>', ...옵션 } 형식이다.
// 결과: { program: { title, host, start, end } | null, song: string | null }
//   host       진행자(없으면 null), start·end는 'HH:MM'
//   song       방금 나온 곡 '제목 - 가수'. 곡 정보를 주는 방송사(MBC)만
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
  async mbc({ channel }) {
    const [schedule, songs] = await Promise.all([
      cachedJson('https://miniapi.imbc.com/Schedule/schedulelist', 60 * 60_000),
      cachedJson('https://miniapi.imbc.com/music/somitem?rtype=jsonp&callback=cb', 20_000),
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
      program: p && { title: p.ProgramTitle, host: null, start: toHhmm(p.StartTime), end: toHhmm(p.EndTime) },
      song: songAge <= SONG_MAX_AGE_MS ? s.SomItem.replace(/^♬\s*/, '').trim() || null : null,
    };
  },

  // MBC 보이는 라디오: 지금 영상이 나가는 프로그램
  async mbcBora() {
    const now = await mbcCurrentBora();
    if (!now) return {};
    return { program: { title: `${now.title} (${now.channelName})`, host: null, start: now.start, end: now.end } };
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

export async function getNowPlaying(meta) {
  const provider = PROVIDERS[meta?.provider];
  if (!provider) return { program: null, song: null };
  const { program = null, song = null } = await provider(meta);
  return { program, song };
}
