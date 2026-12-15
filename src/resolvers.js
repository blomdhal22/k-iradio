// 스트림 URL 해석기
//
// 채널의 source가 객체이면 { resolver: '<이름>', ...옵션 } 형식이다.
// 각 해석기는 옵션을 받아 재생 가능한 스트림 URL 문자열을 돌려준다.

const TIMEOUT_MS = 5000;
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

// body: (선택) 요청 본문(POST 등)
export async function fetchText(url, headers = {}, method = 'GET', body = undefined) {
  const res = await fetch(url, {
    method,
    body,
    headers: { 'user-agent': USER_AGENT, 'accept-language': 'ko-KR,ko;q=0.9', ...headers },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`${new URL(url).host} 응답 ${res.status}`);
  return res.text();
}

// 보이는 라디오처럼 "지금은 방송하지 않는" 상태. 고장(502)과 구분해서 사용자에게 알린다.
export class OffAirError extends Error {
  constructor(message = '지금은 보이는 라디오 방송 시간이 아닙니다') {
    super(message);
    this.name = 'OffAirError';
  }
}

// KST(UTC+9) 기준 현재 시각의 각 부분. day는 '일'~'토'
export function kstParts(now = new Date()) {
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return {
    yyyy: String(kst.getUTCFullYear()),
    mm: pad(kst.getUTCMonth() + 1),
    dd: pad(kst.getUTCDate()),
    hhmm: `${pad(kst.getUTCHours())}:${pad(kst.getUTCMinutes())}`,
    day: '일월화수목금토'[kst.getUTCDay()],
  };
}

// KST 기준 오늘 날짜를 yymmdd 문자열로
function kstDateString(now = new Date()) {
  const { yyyy, mm, dd } = kstParts(now);
  return yyyy.slice(2) + mm + dd;
}

// CBS 편성표(하루치, 약 900KB)는 날짜가 바뀔 때만 다시 받는다.
let cbsSchedule = { date: null, data: null };

export async function cbsTodaySchedule(now = new Date()) {
  const { yyyy, mm, dd } = kstParts(now);
  const today = `${yyyy}-${mm}-${dd}`;
  if (cbsSchedule.date !== today) {
    const data = JSON.parse(
      await fetchText('https://www.cbs.co.kr/schedule/all/ajax', { 'x-requested-with': 'XMLHttpRequest' }, 'POST'),
    );
    if (data.fm?.[0]?.date !== today) throw new Error(`CBS 편성표 날짜가 오늘(${today})이 아닙니다`);
    cbsSchedule = { date: today, data };
  }
  return cbsSchedule.data;
}

// MBC에서 지금 영상이 나가는 프로그램. 영상은 한 번에 한 채널(표준FM 또는 FM4U)에서만 나간다.
// 반환: { channel: 'sfm'|'mfm', channelName, bid, start, end, title, guest } 또는 null
const MBC_BORA_CHANNELS = { 표준FM: 'sfm', FM4U: 'mfm' };

export async function mbcCurrentBora(now = new Date()) {
  const info = JSON.parse(await fetchText('https://miniapi.imbc.com/bora/currentschedule'));
  const { yyyy, mm, dd, hhmm } = kstParts(now);
  const channel = MBC_BORA_CHANNELS[info?.Channel];
  const onAir = info?.Date === `${yyyy}-${mm}-${dd}` && info.StartTime <= hhmm && hhmm < info.EndTime;
  if (!channel || !onAir || !info.BroadCastID) return null;
  return {
    channel,
    channelName: info.Channel,
    bid: info.BroadCastID,
    start: info.StartTime,
    end: info.EndTime,
    title: info.ProgramTitle,
    guest: info.Guest || null,
  };
}

// MBC 재생 주소 API(sminiplay·nminiplay.imbc.com)는 TLS 1.2의 옛 암호 방식(CBC, RSA 키 교환)만 받는다.
// Cloudflare Worker의 런타임(workerd)은 그 방식을 쓰지 않아 HTTPS 연결이 끊긴다(TLS handshake failed).
// 그때는 같은 API를 HTTP로 다시 부른다. 시간 초과는 서버가 느린 것이라 다시 부르지 않는다.
async function fetchMbcApi(url) {
  try {
    return await fetchText(url);
  } catch (err) {
    if (err.name === 'TimeoutError' || /응답 \d+$/.test(err.message)) throw err;
    return fetchText(url.replace(/^https:/, 'http:'));
  }
}

// HTTP 응답은 중간에서 바뀔 수 있으므로 MBC 도메인의 https 주소만 받는다.
function checkMbcUrl(url) {
  const trimmed = url?.trim();
  if (!/^https:\/\/[\w-]+(\.[\w-]+)*\.imbc\.com\//.test(trimmed ?? '')) {
    throw new Error(`MBC: 예상과 다른 스트림 주소입니다 (${trimmed?.slice(0, 40)})`);
  }
  return trimmed;
}

// 부산MBC 날짜코드: 각 숫자를 정해진 알파벳으로 바꾼다.
const BUSAN_MBC_DIGITS = 'qhsagbjcpd'; // 0→q, 1→h, 2→s, ... 9→d

export function busanMbcDateCode(now = new Date()) {
  return [...kstDateString(now)].map((d) => BUSAN_MBC_DIGITS[Number(d)]).join('');
}

const RESOLVERS = {
  // KBS: 채널 코드별 API가 channel_item 배열을 준다. [0]은 라디오, [1]은 보이는 라디오.
  async kbs({ code, index = 0 }) {
    const json = JSON.parse(
      await fetchText(`https://cfpwwwapi.kbs.co.kr/api/v1/landing/live/channel_code/${code}`),
    );
    return json.channel_item?.[index]?.service_url;
  },

  // MBC 본사: 응답 본문 전체가 스트림 URL이다. channel = sfm | mfm | chm
  async mbc({ channel }) {
    return checkMbcUrl(await fetchMbcApi(`https://sminiplay.imbc.com/aacplay.ashx?agent=webapp&channel=${channel}`));
  },

  // MBC 보이는 라디오: 영상 편성 API에서 지금 프로그램(BroadCastID)을 얻어 채널별 재생 API에 넘긴다.
  // channel = sfm | mfm. 생략하면 지금 영상이 나가는 채널.
  // (예전 boraplay.ashx는 채널 구분 없는 주소를 주는데, 그 주소는 500을 낸다.)
  async mbcBora({ channel } = {}) {
    const now = await mbcCurrentBora();
    if (!now) throw new OffAirError();
    if (channel && now.channel !== channel) {
      throw new OffAirError(`지금 MBC 보이는 라디오는 ${now.channelName}에서 방송 중입니다`);
    }
    const params = new URLSearchParams({
      agent: 'webapp', channel: now.channel, bid: now.bid, startTime: now.start.replace(':', ''), callback: 'cb',
    });
    const text = await fetchMbcApi(`https://nminiplay.imbc.com/channelboraplay.ashx?${params}`);
    const url = text.match(/"BoraURL"\s*:\s*"([^"]*)"/)?.[1];
    if (!url) throw new OffAirError();
    return checkMbcUrl(url);
  },

  // CBS 보이는 라디오: 프로그램마다 영상 여부와 주소가 다르다. 편성표에서 지금 프로그램을 찾는다.
  // channel = fm(표준FM) | musicfm | joy4u
  async cbsBora({ channel }) {
    const schedule = await cbsTodaySchedule();
    const { hhmm } = kstParts();
    const program = schedule[channel]?.find((p) => p.startTime <= hhmm && hhmm < p.endTime);
    if (!program?.visibleRadio || !program.visibleRadioUrl) {
      throw new OffAirError(`지금 프로그램(${program?.name ?? '편성 없음'})은 보이는 라디오가 없습니다`);
    }
    return program.visibleRadioUrl;
  },

  // SBS: 응답 본문 전체가 스트림 URL이다.
  async sbs({ path }) {
    return fetchText(`https://apis.sbs.co.kr/play-api/1.0/livestream/${path}?protocol=hls&ssl=Y`);
  },

  // 부산MBC: 오늘 날짜코드가 들어간 URL을 직접 만든다. kind = AM | FM
  async busanMbc({ kind }) {
    return `https://brook.bsmbc.com/live/BusanMBC_${kind}_onairstream.${busanMbcDateCode()}/playlist.m3u8`;
  },

  // EBS FM: 온에어 페이지에 들어 있는 서명된 URL을 꺼낸다. 실패하면 고정 URL을 쓴다.
  async ebs({ fallback }) {
    try {
      const html = await fetchText('https://www.ebs.co.kr/onair?channelCodeString=radio', {
        accept: 'text/html,application/xhtml+xml',
      });
      const url = html.match(/https:\/\/liveotu\.ebs\.co\.kr\/[^'"\s<>]+/)?.[0];
      if (url) return url.replaceAll('&amp;', '&');
    } catch {
      // 아래 fallback 사용
    }
    return fallback;
  },

  // AFN: StreamTheWorld API가 알려 주는 마운트포인트(서버 + 마운트 이름)로 주소를 만든다.
  // 마운트 이름은 방송마다 다르다 (예: AFNP_OSN은 MP3, AFNP_DGUAAC는 AAC).
  async afn({ station }) {
    try {
      const xml = await fetchText(
        `https://playerservices.streamtheworld.com/api/livestream?station=${station}&transports=http%2Chls&version=1.10`,
      );
      for (const block of xml.split('<mountpoint').slice(1)) {
        if (block.match(/<status-code>(\d+)/)?.[1] !== '200') continue;
        const host = block.match(/<ip>([^<]+)<\/ip>/)?.[1];
        const mount = block.match(/<mount>([^<]+)<\/mount>/)?.[1];
        if (host && mount) return `https://${host}/${mount}${mount.endsWith('AAC') ? '.aac' : '.mp3'}`;
      }
    } catch {
      // 아래 기본 주소 사용
    }
    // API를 못 받으면 StreamTheWorld가 그때 살아 있는 서버로 넘겨 주는 주소를 쓴다.
    // (서버를 고정해 두면 바뀌어 403이 난다: 2026-12-11 14613·14943·21633 모두 403, 11 ISS-15)
    return `https://playerservices.streamtheworld.com/api/livestream-redirect/${station}.mp3`;
  },
};

// 채널의 source(또는 bora)를 실제 스트림 URL로 바꾼다.
export async function resolveSource(source) {
  if (typeof source === 'string') return source;

  const resolver = RESOLVERS[source?.resolver];
  if (!resolver) throw new Error(`알 수 없는 해석기: ${source?.resolver}`);

  const url = (await resolver(source))?.trim();
  if (!url || !/^https?:\/\/\S+$/.test(url)) {
    throw new Error(`${source.resolver}: 올바른 스트림 URL을 받지 못했습니다`);
  }
  return url;
}

// 영상 스트림은 영상이 나가는 프로그램에서만 켜지는 경우가 많다(MBC, KBS 1FM, CBS).
// 꺼져 있으면 방송사가 주소는 주지만 그 주소가 404·500을 낸다. 미리 받아 보고 구분한다.
export async function resolveVideoSource(source) {
  const url = await resolveSource(source);
  const res = await fetch(url, {
    headers: { 'user-agent': USER_AGENT },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  await res.body?.cancel();
  if (res.status >= 400 && res.status < 600) throw new OffAirError();
  return url;
}

export function isDynamic(source) {
  return typeof source === 'object' && source !== null;
}

// 주소에 적힌 만료 시각(Unix 초). 읽을 수 없으면 null.
// - CloudFront 서명(KBS, EBS FM): Policy 파라미터 = Base64 JSON의 DateLessThan
// - JWT(SBS): token 파라미터의 가운데 부분 = Base64URL JSON의 exp
export function urlExpiry(url) {
  try {
    const params = new URL(url).searchParams;
    const policy = params.get('Policy');
    if (policy) {
      // CloudFront는 Base64의 + = / 를 - _ ~ 로 바꿔 쓴다.
      const json = atob(policy.replace(/-/g, '+').replace(/_/g, '=').replace(/~/g, '/'));
      const exp = JSON.parse(json).Statement?.[0]?.Condition?.DateLessThan?.['AWS:EpochTime'];
      return Number.isFinite(exp) ? exp : null;
    }
    const token = params.get('token');
    if (token) {
      const payload = token.split('.')[1] ?? '';
      const exp = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))).exp;
      return Number.isFinite(exp) ? exp : null;
    }
  } catch {
    // 형식이 다르면 만료 시각을 모르는 것으로 본다.
  }
  return null;
}

// 해석기 결과를 얼마 동안 재사용할지(ms). 0이면 보관하지 않는다.
// 방송사 API 호출을 줄이려고 최대 12시간까지 보관하되,
// 만료 시각이 적힌 주소는 남은 시간의 절반까지만 쓴다. 그래야 나눠 주는 주소에
// 늘 원래 유효기간의 절반 이상이 남는다. (KBS 48시간 → 12시간, EBS FM 24시간 → 12시간, SBS 12시간 → 6시간)
export const MAX_CACHE_MS = 12 * 60 * 60 * 1000;
// 만료 시각을 읽을 수 없는 토큰(MBC의 _lsu_sa_는 암호화돼 있다, 또는 형식이 바뀐 토큰)은
// 그동안 문제없이 써 온 30분을 유지한다.
const UNKNOWN_TOKEN_CACHE_MS = 30 * 60 * 1000;

export function cacheTtlMs(source, url, now = Date.now()) {
  // 부산MBC는 날짜코드로 바로 계산해 방송사 호출이 없고, 자정(KST)에 주소가 바뀐다.
  if (source?.resolver === 'busanMbc') return 0;
  const exp = urlExpiry(url);
  if (exp !== null) return Math.max(0, Math.min(MAX_CACHE_MS, (exp * 1000 - now) / 2));
  // 쿼리가 없는 주소(AFN)는 토큰이 없으니 최대로 보관한다.
  return new URL(url).search ? UNKNOWN_TOKEN_CACHE_MS : MAX_CACHE_MS;
}
