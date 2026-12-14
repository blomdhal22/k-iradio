'use strict';

// theme 키는 index.html <head>의 스크립트도 읽는다(이름을 바꾸면 함께 바꾼다).
// 멈춘 상태의 탭 제목. index.html의 <title>(검색 결과에도 쓰임)을 그대로 쓴다.
const SITE_TITLE = document.title;
const STORAGE_KEYS = { region: 'radio.region', volume: 'radio.volume', theme: 'radio.theme' };

// HTTPS로 연 페이지(Cloudflare 배포)에서는 브라우저가 http:// 스트림을 막는다(혼합 콘텐츠).
// http://로 연 로컬 서버에서는 모든 채널이 들린다.
const HTTPS_PAGE = location.protocol === 'https:';
// HTTPS 페이지에서 http:// 전용 채널: 이 페이지에서는 재생할 수 없어(혼합 콘텐츠) 새 탭에서 연다.
const NEW_TAB_TEXT = '새 탭에서 열었습니다';
const HTTP_BLOCKED_TEXT = '이 채널은 [새 탭에서 재생]으로 들어 주세요';

const els = {
  toggleBtn: document.getElementById('toggleBtn'),
  nowTitle: document.getElementById('nowTitle'),
  nowProgram: document.getElementById('nowProgram'),
  nowSong: document.getElementById('nowSong'),
  nowStatus: document.getElementById('nowStatus'),
  volume: document.getElementById('volume'),
  muteBtn: document.getElementById('muteBtn'),
  actions: document.getElementById('actions'),
  copyBtn: document.getElementById('copyBtn'),
  openBtn: document.getElementById('openBtn'),
  boraBtn: document.getElementById('boraBtn'),
  resetBtn: document.getElementById('resetBtn'),
  audio: document.getElementById('audio'),
  video: document.getElementById('video'),
  regionTabs: document.getElementById('regionTabs'),
  channelList: document.getElementById('channelList'),
  toast: document.getElementById('toast'),
  httpNote: document.getElementById('httpNote'),
  themeBtn: document.getElementById('themeBtn'),
};

const state = {
  regions: [],
  stations: [],
  region: null,
  station: null, // 선택된 채널
  bora: false, // 보이는 라디오로 듣는 중인지
  url: null, // 현재 스트림 URL
  seq: 0, // 채널 전환 요청 번호. 늦게 도착한 응답을 버리는 데 쓴다.
  hls: null,
  media: null, // 지금 쓰는 <audio> 또는 <video>
  phase: 'idle', // idle | loading | playing | stopped | error
  onFatal: null, // 재생 중 복구할 수 없는 오류가 났을 때 부를 함수
  nowPlaying: null, // { stationId, program, song, bora } 지금 프로그램·곡 정보, 보이는 라디오가 나오는지
  features: {}, // 서버의 기능 스위치(/api/stations의 features)
  muted: false, // 음소거. 새로고침하면 풀린다(볼륨 값만 기억한다).
  lastVolume: 0.8, // 0이 아닌 마지막 볼륨. 볼륨 0에서 음소거를 풀 때 되돌릴 값
};

// ---------------------------------------------------------------------------
// 유틸
// ---------------------------------------------------------------------------

function load(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 저장소를 쓸 수 없으면 무시
  }
}

// ---------------------------------------------------------------------------
// 화면 테마: 라이트 모드 / 다크 모드. 버튼은 "누르면 바뀔 모드"를 보여 준다.
// 고른 적이 없으면 OS 설정(prefers-color-scheme)을 따르고, 누르면 그 모드를 저장한다.
// <html data-theme="light|dark">가 있으면 CSS가 그 색으로 고정한다. 버튼 글자·아이콘도 CSS가 고른다.
// 저장된 값은 첫 화면 깜빡임을 막으려고 index.html <head>의 짧은 스크립트가 먼저 적용한다.
// ---------------------------------------------------------------------------

const THEME_NAMES = { light: '라이트 모드', dark: '다크 모드' };
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

// 저장된 모드. 고른 적이 없거나 예전 값('system')이면 null.
function savedTheme() {
  const theme = load(STORAGE_KEYS.theme);
  return theme === 'light' || theme === 'dark' ? theme : null;
}

// 지금 화면에 보이는 모드
function shownTheme() {
  return savedTheme() ?? (darkQuery.matches ? 'dark' : 'light');
}

function applyTheme() {
  const saved = savedTheme();
  if (saved) document.documentElement.dataset.theme = saved;
  else delete document.documentElement.dataset.theme;
  const next = THEME_NAMES[shownTheme() === 'dark' ? 'light' : 'dark'];
  els.themeBtn.setAttribute('aria-label', `${next}로 전환`);
  els.themeBtn.title = `누르면 ${next}로 바뀝니다`;
}

function bindThemeButton() {
  els.themeBtn.addEventListener('click', () => {
    save(STORAGE_KEYS.theme, shownTheme() === 'dark' ? 'light' : 'dark');
    applyTheme();
  });
  // 고른 적이 없을 때 OS 설정이 바뀌면 화면(CSS)과 함께 버튼 안내도 바꾼다.
  darkQuery.addEventListener('change', applyTheme);
  // 다른 탭에서 바꾸면 이 탭도 따라간다.
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEYS.theme) applyTheme();
  });
}

let toastTimer;
function showToast(message, ms = 1800) {
  els.toast.textContent = message;
  els.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('is-visible'), ms);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    textarea.remove();
    return ok;
  }
}

function isActive() {
  return state.phase === 'loading' || state.phase === 'playing';
}

// ---------------------------------------------------------------------------
// 화면 갱신
// ---------------------------------------------------------------------------

const PHASE_TEXT = {
  idle: '',
  loading: '연결 중…',
  playing: '재생 중',
  stopped: '정지됨',
  error: '이 채널은 지금 재생할 수 없습니다',
};

function setPhase(phase, message) {
  state.phase = phase;
  if (phase === 'idle' || phase === 'stopped' || phase === 'error') stopNowPlaying();
  els.nowStatus.textContent = message ?? (phase === 'playing' && state.bora ? '보이는 라디오 재생 중' : PHASE_TEXT[phase]);
  els.nowStatus.classList.toggle('is-playing', phase === 'playing');
  els.nowStatus.classList.toggle('is-error', phase === 'error');
  updateControls();
}

function updateControls() {
  const { station } = state;
  const active = isActive();

  els.toggleBtn.disabled = !station;
  els.toggleBtn.classList.toggle('is-active', active);
  els.toggleBtn.setAttribute('aria-label', active ? '정지' : '재생');

  els.nowTitle.textContent = station ? station.name : '채널을 선택해 주세요';
  document.title = station && state.phase !== 'idle' ? `${station.name} | k-iradio` : SITE_TITLE;

  els.actions.hidden = !station;
  els.copyBtn.disabled = !state.url;
  els.openBtn.disabled = !state.url;
  els.boraBtn.hidden = !station?.hasBora;
  renderBoraButton();

  for (const btn of els.channelList.querySelectorAll('.channel')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.id === station?.id));
  }

  if ('mediaSession' in navigator) {
    navigator.mediaSession.playbackState = active ? 'playing' : station ? 'paused' : 'none';
  }
}

function renderTabs() {
  els.regionTabs.replaceChildren(
    ...state.regions.map((region) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = region.name;
      btn.setAttribute('aria-current', String(region.id === state.region));
      btn.addEventListener('click', () => selectRegion(region.id));
      return btn;
    }),
  );
}

function renderChannels() {
  const visible = state.stations.filter((s) => s.regions.includes('*') || s.regions.includes(state.region));

  // 데이터에 나온 순서대로 방송사 그룹을 묶는다.
  const groups = new Map();
  for (const station of visible) {
    if (!groups.has(station.group)) groups.set(station.group, []);
    groups.get(station.group).push(station);
  }

  const sections = [];
  for (const [groupName, stations] of groups) {
    const section = document.createElement('section');
    section.className = 'group';

    const heading = document.createElement('h2');
    heading.textContent = groupName;

    const grid = document.createElement('div');
    grid.className = 'grid';
    for (const station of stations) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'channel';
      btn.dataset.id = station.id;
      // 이름과 설명(있으면) 두 줄. 설명은 이름만으로 어떤 방송인지 알기 어려운 채널에 붙는다(예: KBS 1FM → 클래식FM).
      const label = document.createElement('span');
      label.className = 'channel-label';
      const name = document.createElement('span');
      name.className = 'channel-name';
      name.textContent = station.name;
      label.append(name);
      if (station.desc) {
        // ' · '로 나눈 덩어리(예: '클래식FM', '클래식·국악')는 한 줄에 두고, 덩어리 사이에서만 줄을 바꾼다.
        const desc = document.createElement('span');
        desc.className = 'channel-desc';
        station.desc.split(' · ').forEach((part, i) => {
          if (i) desc.append(' · ');
          const chunk = document.createElement('span');
          chunk.textContent = part;
          desc.append(chunk);
        });
        label.append(desc);
      }
      btn.append(label);
      const httpBlocked = HTTPS_PAGE && station.httpOnly;
      if (httpBlocked) {
        btn.classList.add('is-http');
        btn.title = '새 탭에서 재생됩니다';
      }
      const badgeText = httpBlocked ? '새 탭' : station.video ? '영상' : station.hasBora ? '보이는' : null;
      if (badgeText) {
        const badge = document.createElement('span');
        badge.className = 'badge';
        badge.textContent = badgeText;
        btn.append(badge);
      }
      grid.append(btn);
    }

    section.append(heading, grid);
    sections.push(section);
  }
  els.channelList.replaceChildren(...sections);
  updateControls();
}

function selectRegion(id) {
  state.region = id;
  save(STORAGE_KEYS.region, id);
  renderTabs();
  renderChannels();
}

// ---------------------------------------------------------------------------
// 재생
// ---------------------------------------------------------------------------

function stopMedia() {
  if (state.hls) {
    state.hls.destroy();
    state.hls = null;
  }
  state.media = null;
  state.onFatal = null;
  for (const media of [els.audio, els.video]) {
    media.pause();
    media.removeAttribute('src');
    media.load();
  }
  els.video.hidden = true;
}

function startPlayback(media, seq) {
  const result = media.play();
  result?.catch((err) => {
    if (seq !== state.seq) return;
    if (err.name === 'NotAllowedError') setPhase('stopped', '재생 버튼을 눌러 주세요');
    // AbortError 등은 채널 전환 중 생기는 것이라 무시한다.
  });
}

// 아이폰·아이패드(iOS·iPadOS)는 페이지가 미디어 음량을 바꿀 수 없다. 그런 기기에서는 슬라이더를 숨기고
// 음소거 버튼만 둔다. 최신 iOS(아이폰 17, 2026-12 확인)는 volume에 넣은 값을 그대로 돌려주면서 소리는
// 바꾸지 않으므로 값 확인만으로는 알 수 없어, 기기 이름으로 구분한다. 아이패드는 기본으로 자신을 Mac이라고
// 알리므로 "Mac인데 터치가 된다"로 찾는다. 예전 iOS처럼 값이 1로 남는 브라우저도 함께 잡는다.
const IS_IOS =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const CAN_SET_VOLUME =
  !IS_IOS &&
  (() => {
    const probe = document.createElement('audio');
    probe.volume = 0.5;
    return probe.volume === 0.5;
  })();
if (!CAN_SET_VOLUME) document.documentElement.classList.add('no-volume-control');

// 볼륨과 음소거를 두 미디어 요소와 화면에 반영한다. 볼륨 0도 음소거 아이콘으로 보여 준다.
function applyVolume() {
  const volume = Number(els.volume.value);
  const silent = state.muted || volume === 0;
  for (const media of [els.audio, els.video]) {
    media.volume = volume;
    media.muted = state.muted;
  }
  els.muteBtn.classList.toggle('is-muted', silent);
  els.muteBtn.setAttribute('aria-pressed', String(silent));
  els.muteBtn.title = silent ? '음소거 해제' : '음소거';
  els.volume.closest('.volume').classList.toggle('is-muted', silent);
}

function playUrl(url, seq, useVideo, onFatal) {
  const media = useVideo ? els.video : els.audio;
  state.media = media;
  state.onFatal = onFatal;
  applyVolume();
  els.video.hidden = !useVideo;

  const isHls = url.includes('.m3u8');

  if (isHls && window.Hls?.isSupported()) {
    const hls = new Hls({ lowLatencyMode: false });
    let recovered = false;
    state.hls = hls;

    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      if (state.hls === hls) startPlayback(media, seq);
    });
    hls.on(Hls.Events.ERROR, (_event, data) => {
      if (state.hls !== hls || !data.fatal) return;
      if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !recovered) {
        recovered = true;
        hls.recoverMediaError();
        return;
      }
      hls.destroy();
      state.hls = null;
      onFatal();
    });

    hls.loadSource(url);
    hls.attachMedia(media);
  } else {
    // Safari의 네이티브 HLS, 또는 MP3/AAC 직접 스트림
    media.src = url;
    startPlayback(media, seq);
  }
}

// 서버가 KBS 주소를 받지 못하면(배포 서버가 해외 데이터센터에서 돌 때) 실패 응답에 KBS 채널 코드가 온다.
// KBS API는 브라우저가 직접 불러도 되므로(CORS 허용) 그 코드로 직접 묻는다.
// 한 번 이렇게 된 채널은 이 페이지를 닫을 때까지 처음부터 직접 묻는다(서버 왕복을 아낀다).
const directSources = new Map(); // `${id}:${bora}` → { kbs, index }

async function fetchKbsDirect({ kbs, index = 0 }) {
  const res = await fetch(`https://cfpwwwapi.kbs.co.kr/api/v1/landing/live/channel_code/${encodeURIComponent(kbs)}`);
  if (!res.ok) throw new Error(`KBS 응답 ${res.status}`);
  const url = (await res.json()).channel_item?.[index]?.service_url;
  if (!/^https?:\/\//.test(url ?? '')) throw new Error('KBS가 스트림 주소를 주지 않았습니다');
  return url;
}

// 서버에 스트림 주소를 묻는다. 영상이 나오지 않는 시간이면 offAir가 붙은 오류를 던진다.
async function fetchStreamUrl(station, bora, fresh = false) {
  const key = `${station.id}:${bora}`;
  if (directSources.has(key)) return fetchKbsDirect(directSources.get(key));

  const params = new URLSearchParams();
  if (bora) params.set('bora', '1');
  if (fresh) params.set('fresh', '1');
  const res = await fetch(`/api/stream/${encodeURIComponent(station.id)}?${params}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok && typeof body.direct?.kbs === 'string') {
    directSources.set(key, body.direct);
    return fetchKbsDirect(body.direct);
  }
  if (!res.ok || !body.url) {
    const err = new Error(body.error ?? `HTTP ${res.status}`);
    err.offAir = Boolean(body.offAir);
    throw err;
  }
  return body.url;
}

async function tune(station, bora = false, { retried = false, url: knownUrl } = {}) {
  const seq = ++state.seq;
  stopMedia();

  state.station = station;
  state.bora = bora;
  state.url = null;

  // HTTPS 페이지의 http:// 전용 채널은 새 탭에서 연다. 클릭한 순간에 열어야 팝업 차단에 걸리지 않으므로
  // 주소를 기다리지 않고 서버의 넘겨주기 주소(/api/listen)를 연다. [URL 복사]용 주소는 따로 받아 둔다.
  if (HTTPS_PAGE && station.httpOnly && !bora) {
    window.open(`/api/listen/${encodeURIComponent(station.id)}`, '_blank', 'noopener');
    setPhase('stopped', NEW_TAB_TEXT);
    updateMediaSession();
    fetchStreamUrl(station, false)
      .then((url) => {
        if (seq !== state.seq) return;
        state.url = url;
        updateControls();
      })
      .catch(() => {});
    return;
  }

  setPhase('loading');
  updateMediaSession();
  startNowPlaying();

  let url = knownUrl;
  if (!url) {
    try {
      url = await fetchStreamUrl(station, bora, retried);
    } catch (err) {
      if (seq !== state.seq) return;
      if (err.offAir && bora) {
        // 보던 프로그램이 끝나 영상이 꺼졌다. 일반 라디오로 돌아간다.
        showToast(err.message, 4000);
        tune(station, false);
      } else {
        setPhase('error', err.offAir ? err.message : '스트림 주소를 가져오지 못했습니다');
      }
      return;
    }
  }
  if (seq !== state.seq) return; // 그새 다른 채널로 바뀌었다.

  state.url = url;
  updateControls();

  // http:// 스트림은 HTTPS 페이지에서 재생할 수 없다. 주소만 남겨(URL 복사·새 탭) 안내하고 멈춘다.
  if (HTTPS_PAGE && url.startsWith('http://')) {
    setPhase('error', HTTP_BLOCKED_TEXT);
    return;
  }

  playUrl(url, seq, station.video || bora, () => {
    if (seq !== state.seq) return;
    // 토큰이 만료됐을 수 있으니 새 주소로 한 번만 다시 시도한다.
    if (!retried) {
      tune(station, bora, { retried: true });
    } else {
      stopMedia();
      setPhase('error');
    }
  });
}

// ---------------------------------------------------------------------------
// 지금 프로그램·곡 정보: 재생을 시작할 때 묻고, 그다음은 프로그램이 끝날 때 다음 프로그램을 묻는다.
// 서버가 프로그램이 끝날 때까지 남은 초(program.secondsLeft)를 함께 주므로 정해진 간격으로 묻지 않는다.
// 곡 정보를 주는 채널(hasSong, 곡 정보 스위치를 켠 서버에서만)은 곡이 자주 바뀌어 30초마다 묻는다.
// 보이는 라디오 채널은 같은 응답의 bora로 지금 영상이 나오는지 받아 전환 버튼에 표시한다. 영상은 보통
// 프로그램 단위로 켜지고 꺼지므로 따로 묻지 않는다. 프로그램 정보가 없는 채널(iFM)은 재생을 시작할 때만 묻는다.
// 탭이 안 보이는 동안(다른 탭, 창 최소화, 화면 잠금)은 묻지 않고, 다시 보이면 바로 새로 받는다.
// ---------------------------------------------------------------------------

const PROGRAM_END_MARGIN_MS = 5_000; // 방송사 쪽 전환이 조금 늦을 수 있어 끝 시각에서 몇 초 지나서 묻는다.
const PROGRAM_STALE_RETRY_MS = 60_000; // 끝난 프로그램이 아직 나오면 1분 뒤 다시
const PROGRAM_UNKNOWN_RETRY_MS = 10 * 60_000; // 끝 시각을 모르거나 요청이 실패하면 10분 뒤 다시
const SONG_INTERVAL_MS = 30_000;

// 방송 정보를 물을 채널인지: 프로그램 정보가 있거나, 방송 정보를 켠 서버의 보이는 라디오 채널
const wantsNowPlaying = (station) =>
  Boolean(station?.hasNowPlaying || (station?.hasBora && state.features.nowPlaying));

// 다음에 물을 때까지 기다릴 시간(ms). info는 방금 받은 응답(실패했으면 null).
// null이면 다음 차례를 잡지 않는다(탭이 다시 보일 때만 묻는다).
function nextNowPlayingDelay(station, info) {
  if (!station.hasNowPlaying) return null; // 보이는 라디오 여부만 묻는 채널
  const left = info?.program?.secondsLeft;
  let delay;
  if (typeof left !== 'number') delay = PROGRAM_UNKNOWN_RETRY_MS;
  else if (left <= 0) delay = PROGRAM_STALE_RETRY_MS;
  else delay = left * 1000 + PROGRAM_END_MARGIN_MS;
  return station.hasSong ? Math.min(delay, SONG_INTERVAL_MS) : delay;
}

let nowPlayingTimer = null;
let nowPlayingPoll = null; // 지금 채널의 갱신 함수. 탭이 다시 보이면 이어서 부른다.

function renderNowPlaying() {
  const { program, song } = state.nowPlaying ?? {};
  const programText = program ? [program.title, program.host].filter(Boolean).join(' · ') : '';
  els.nowProgram.textContent = programText;
  els.nowProgram.title = program?.start && program?.end ? `${programText} (${program.start}~${program.end})` : programText;
  els.nowProgram.hidden = !programText;
  els.nowSong.textContent = song ? `♪ ${song}` : '';
  els.nowSong.title = song ?? '';
  els.nowSong.hidden = !song;
}

// 보이는 라디오 전환 버튼: 지금 영상이 나오는지 알면 표시한다(나옴: 강조색과 점, 안 나옴: 흐리게).
// 안 나온다고 표시돼도 누를 수 있다. 누르면 다시 확인하고, 그래도 없으면 알림만 보여 준다.
function renderBoraButton() {
  const { station, nowPlaying } = state;
  const onAir = nowPlaying && nowPlaying.stationId === station?.id ? nowPlaying.bora : null;
  const known = !state.bora && typeof onAir === 'boolean';
  els.boraBtn.textContent = state.bora ? '일반 라디오로 전환' : known && !onAir ? '보이는 라디오 없는 시간' : '보이는 라디오로 전환';
  els.boraBtn.classList.toggle('is-on-air', known && onAir);
  els.boraBtn.classList.toggle('is-off-air', known && !onAir);
  els.boraBtn.title = !known ? '' : onAir ? '지금 보이는 라디오가 방송 중입니다' : '지금은 보이는 라디오 방송 시간이 아닙니다. 누르면 다시 확인합니다';
}

function stopNowPlaying() {
  clearTimeout(nowPlayingTimer);
  nowPlayingTimer = null;
  nowPlayingPoll = null;
  if (state.nowPlaying) {
    state.nowPlaying = null;
    renderNowPlaying();
    renderBoraButton();
    updateMediaSession();
  }
}

function startNowPlaying() {
  clearTimeout(nowPlayingTimer);
  nowPlayingTimer = null;
  nowPlayingPoll = null;
  const { station, seq } = state;
  // 같은 채널(보이는 라디오 전환, 재시도)이면 보이던 정보를 그대로 두고 새로 받는다.
  if (state.nowPlaying && state.nowPlaying.stationId !== station?.id) stopNowPlaying();
  if (!wantsNowPlaying(station)) return;

  const poll = async () => {
    nowPlayingTimer = null;
    let info = null;
    try {
      const res = await fetch(`/api/nowplaying/${encodeURIComponent(station.id)}`);
      if (res.ok) info = await res.json();
    } catch {
      // 실패하면 보이던 정보를 두고 나중에 다시 묻는다.
    }
    if (seq !== state.seq) return; // 그새 다른 채널로 바뀌었거나 멈췄다.
    if (info) {
      state.nowPlaying = { stationId: station.id, ...info };
      renderNowPlaying();
      renderBoraButton();
      updateMediaSession();
    }
    // 탭이 안 보이면 다음 차례를 잡지 않는다. 다시 보이면 onVisibilityChange가 이어서 부른다.
    const delay = nextNowPlayingDelay(station, info);
    if (!document.hidden && delay !== null) {
      clearTimeout(nowPlayingTimer); // 타이머는 언제나 하나만 둔다.
      nowPlayingTimer = setTimeout(poll, delay);
    }
  };
  nowPlayingPoll = poll;
  poll();
}

function onVisibilityChange() {
  if (document.hidden) {
    // 갱신만 멈추고 보이던 정보는 그대로 둔다.
    clearTimeout(nowPlayingTimer);
    nowPlayingTimer = null;
  } else if (nowPlayingPoll) {
    clearTimeout(nowPlayingTimer);
    nowPlayingPoll();
  }
}

function stop() {
  state.seq++;
  stopMedia();
  setPhase('stopped');
}

function reset() {
  state.seq++;
  stopMedia();
  state.station = null;
  state.bora = false;
  state.url = null;
  setPhase('idle');
  updateMediaSession();
}

// OS 미디어 컨트롤(잠금 화면 등)에 곡 → 프로그램 → 채널 이름 순으로 보여 준다.
function updateMediaSession() {
  if (!('mediaSession' in navigator)) return;
  const { station } = state;
  if (!station) {
    navigator.mediaSession.metadata = null;
    return;
  }
  const program = state.nowPlaying?.program?.title;
  const song = state.nowPlaying?.song;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: song ?? program ?? station.name,
    artist: song || program ? [station.name, song && program].filter(Boolean).join(' · ') : station.group,
    album: '라디오',
  });
}

function setupMediaSession() {
  if (!('mediaSession' in navigator)) return;
  const handlers = {
    play: () => state.station && !isActive() && tune(state.station, state.bora),
    pause: stop,
    stop,
  };
  for (const [action, handler] of Object.entries(handlers)) {
    try {
      navigator.mediaSession.setActionHandler(action, handler);
    } catch {
      // 지원하지 않는 동작은 건너뛴다.
    }
  }
}

// ---------------------------------------------------------------------------
// 이벤트 연결
// ---------------------------------------------------------------------------

function bindEvents() {
  bindThemeButton();

  document.addEventListener('visibilitychange', onVisibilityChange);

  els.channelList.addEventListener('click', (event) => {
    const btn = event.target.closest('.channel');
    if (!btn) return;
    const station = state.stations.find((s) => s.id === btn.dataset.id);
    if (!station) return;
    if (station.id === state.station?.id && !state.bora && isActive()) return; // 이미 듣는 중
    tune(station);
  });

  els.toggleBtn.addEventListener('click', () => {
    if (!state.station) return;
    if (isActive()) stop();
    else tune(state.station, state.bora);
  });

  els.volume.addEventListener('input', () => {
    const volume = Number(els.volume.value);
    if (volume > 0) {
      state.lastVolume = volume;
      state.muted = false; // 볼륨을 움직이면 음소거를 푼다.
    }
    applyVolume();
    save(STORAGE_KEYS.volume, String(volume));
  });

  els.muteBtn.addEventListener('click', () => {
    if (state.muted || Number(els.volume.value) === 0) {
      state.muted = false;
      // 볼륨을 0까지 내려 둔 상태였으면 마지막으로 듣던 크기로 되돌린다.
      if (Number(els.volume.value) === 0) {
        els.volume.value = String(state.lastVolume);
        save(STORAGE_KEYS.volume, els.volume.value);
      }
    } else {
      state.muted = true;
    }
    applyVolume();
  });

  // 보이는 라디오 영상의 자체 컨트롤로 소리를 바꾸면 위쪽 볼륨 칸도 맞춘다.
  els.video.addEventListener('volumechange', () => {
    const { muted, volume } = els.video;
    if (muted === state.muted && volume === Number(els.volume.value)) return; // applyVolume이 바꾼 것
    state.muted = muted;
    els.volume.value = String(volume);
    if (volume > 0) state.lastVolume = volume;
    save(STORAGE_KEYS.volume, els.volume.value);
    applyVolume();
  });

  els.copyBtn.addEventListener('click', async () => {
    if (!state.url) return;
    showToast((await copyText(state.url)) ? '스트림 URL을 복사했습니다' : '복사하지 못했습니다');
  });

  els.openBtn.addEventListener('click', () => {
    if (state.url) window.open(state.url, '_blank', 'noopener');
  });

  els.boraBtn.addEventListener('click', async () => {
    const { station } = state;
    if (!station?.hasBora) return;
    if (state.bora) {
      tune(station, false);
      return;
    }
    // 영상이 나오는지 먼저 확인한다. 나오지 않는 시간이면 듣던 라디오를 끊지 않고 알려만 준다.
    const seq = state.seq;
    els.boraBtn.disabled = true;
    try {
      const url = await fetchStreamUrl(station, true);
      if (seq === state.seq) tune(station, true, { url });
    } catch (err) {
      if (seq !== state.seq) return;
      showToast(err.offAir ? err.message : '보이는 라디오 주소를 가져오지 못했습니다', 4000);
      if (err.offAir && state.nowPlaying?.stationId === station.id) {
        state.nowPlaying.bora = false; // 확인한 결과를 버튼 표시에도 반영한다.
        renderBoraButton();
      }
    } finally {
      els.boraBtn.disabled = false;
    }
  });

  els.resetBtn.addEventListener('click', reset);

  for (const media of [els.audio, els.video]) {
    media.addEventListener('playing', () => {
      if (media === state.media) setPhase('playing');
    });
    media.addEventListener('waiting', () => {
      if (media === state.media && state.phase === 'playing') els.nowStatus.textContent = '버퍼링 중…';
    });
    // hls.js를 쓰지 않을 때(직접 스트림, 네이티브 HLS)의 오류와 끊김
    for (const type of ['error', 'ended']) {
      media.addEventListener(type, () => {
        if (media === state.media && !state.hls && media.hasAttribute('src')) state.onFatal?.();
      });
    }
  }
}

// ---------------------------------------------------------------------------
// 시작
// ---------------------------------------------------------------------------

async function init() {
  const savedVolume = Number(load(STORAGE_KEYS.volume));
  if (load(STORAGE_KEYS.volume) !== null && savedVolume >= 0 && savedVolume <= 1) {
    els.volume.value = String(savedVolume);
    if (savedVolume > 0) state.lastVolume = savedVolume;
  }
  applyVolume();
  applyTheme();
  els.httpNote.hidden = !HTTPS_PAGE;

  bindEvents();
  setupMediaSession();

  try {
    const res = await fetch('/api/stations');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    state.regions = data.regions;
    state.stations = data.stations;
    state.features = data.features ?? {};
  } catch (err) {
    const box = document.createElement('p');
    box.className = 'error-box';
    box.textContent = `채널 목록을 불러오지 못했습니다 (${err.message}). 잠시 후 다시 시도해 주세요.`;
    els.channelList.replaceChildren(box);
    return;
  }

  const savedRegion = load(STORAGE_KEYS.region);
  state.region = state.regions.some((r) => r.id === savedRegion) ? savedRegion : state.regions[0].id;
  renderTabs();
  renderChannels();
}

init();
