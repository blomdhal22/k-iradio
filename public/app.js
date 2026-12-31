'use strict';

// theme·skin 키는 index.html <head>의 스크립트도 읽는다(이름을 바꾸면 함께 바꾼다).
// 멈춘 상태의 탭 제목. index.html의 <title>(검색 결과에도 쓰임)을 그대로 쓴다.
const SITE_TITLE = document.title;
// 공유하는 주소: 미리보기(workers.dev)·LAN 주소가 아닌 대표 주소(index.html의 canonical).
const SHARE_URL = document.querySelector('link[rel="canonical"]').href;
const STORAGE_KEYS = { region: 'radio.region', volume: 'radio.volume', theme: 'radio.theme', skin: 'radio.skin' };
// 이 페이지(04 ADR-38): pageRegion 처음 목록의 권역, pageRegions 쓰는 권역('*' 또는 'busan …'), pageChannel 골라 둘 채널 id
const PAGE = document.documentElement.dataset;

// HTTPS로 연 페이지(Cloudflare 배포)에서는 브라우저가 http:// 스트림을 막는다(혼합 콘텐츠).
// http://로 연 로컬 서버에서는 모든 채널이 들린다.
const HTTPS_PAGE = location.protocol === 'https:';
// HTTPS 페이지에서 http:// 전용 채널: 이 페이지에서는 재생할 수 없어(혼합 콘텐츠) 새 탭에서 연다.
const NEW_TAB_TEXT = '새 탭에서 열었습니다';
const HTTP_BLOCKED_TEXT = '이 채널은 스트림 URL을 복사해 VLC 등에서 들어 주세요';
const NEW_TAB_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 4h7v7M20 4l-9 9"/><path d="M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/></svg>';

const els = {
  toggleBtn: document.getElementById('toggleBtn'),
  now: document.querySelector('.now'),
  nowTitle: document.getElementById('nowTitle'),
  nowProgram: document.getElementById('nowProgram'),
  nowStatus: document.getElementById('nowStatus'),
  nowMeta: document.querySelector('.now-meta'),
  nowFreq: document.getElementById('nowFreq'),
  volume: document.getElementById('volume'),
  muteBtn: document.getElementById('muteBtn'),
  copyBtn: document.getElementById('copyBtn'),
  homeLink: document.getElementById('homeLink'),
  boraBtn: document.getElementById('boraBtn'),
  songBtn: document.getElementById('songBtn'),
  audio: document.getElementById('audio'),
  video: document.getElementById('video'),
  regionTabs: document.getElementById('regionTabs'),
  channelList: document.getElementById('channelList'),
  toast: document.getElementById('toast'),
  player: document.getElementById('player'),
  playerRow: document.querySelector('.player-row'),
  pipBtn: document.getElementById('pipBtn'),
  pipNote: document.getElementById('pipNote'),
  pipBackBtn: document.getElementById('pipBackBtn'),
  httpNote: document.getElementById('httpNote'),
  themeBtn: document.getElementById('themeBtn'),
  modeMenu: document.getElementById('modeMenu'),
  moreBtn: document.getElementById('moreBtn'),
  moreMenu: document.getElementById('moreMenu'),
  themeItem: document.getElementById('themeItem'),
  themeMenu: document.getElementById('themeMenu'),
  sleepItem: document.getElementById('sleepItem'),
  sleepLeft: document.getElementById('sleepLeft'),
  sleepMenu: document.getElementById('sleepMenu'),
  sleepChip: document.getElementById('sleepChip'),
  sleepChipText: document.getElementById('sleepChipText'),
  shareItem: document.getElementById('shareItem'),
  installItem: document.getElementById('installItem'),
  addHomeItem: document.getElementById('addHomeItem'),
  aboutItem: document.getElementById('aboutItem'),
  aboutDialog: document.getElementById('aboutDialog'),
  aboutClose: document.getElementById('aboutClose'),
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
  phase: 'idle', // idle | loading | playing | interrupted | stopped | error
  started: false, // 지금 스트림에 play()를 불렀는지
  resumeOnReturn: false, // 화면으로 돌아오면 다시 재생할지(interrupted일 때만)
  onFatal: null, // 재생 중 복구할 수 없는 오류가 났을 때 부를 함수
  nowPlaying: null, // { stationId, program, song, bora } (/api/nowplaying)
  features: {}, // /api/stations의 features
  muted: false, // 음소거. 새로고침하면 풀린다(볼륨 값만 기억한다).
  lastVolume: 1, // 0이 아닌 마지막 볼륨(슬라이더 위치). 볼륨 0에서 음소거를 풀 때 되돌릴 값
  sleepEnd: 0, // 수면 타이머가 정지할 시각(Date.now 기준). 0이면 꺼짐
  sleepMinutes: 0, // 고른 수면 타이머 항목(분). 0이면 끄기
  fade: 1, // 수면 타이머 끝의 소리 줄임 배율(볼륨 위치에 곱한다). 1이면 그대로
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
// 화면 모드 메뉴: 라이트 모드 / 다크 모드 / 시스템 설정(기본, 04 ADR-16).
// 라이트·다크는 <html data-theme>로 고정하고, 시스템 설정은 속성을 지워 CSS가 OS 설정을 따르게 한다.
// 저장된 값은 첫 화면 깜빡임을 막으려고 index.html <head>의 짧은 스크립트가 먼저 적용한다.
// ---------------------------------------------------------------------------

const MODE_NAMES = { light: '라이트 모드', dark: '다크 모드', auto: '시스템 설정' };

// 저장된 모드. 고른 적이 없거나 모르는 값(예전 'system')이면 'auto'.
function savedMode() {
  const mode = load(STORAGE_KEYS.theme);
  return mode === 'light' || mode === 'dark' ? mode : 'auto';
}

function applyTheme() {
  const mode = savedMode();
  if (mode === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = mode;
  const label = `화면 모드: ${MODE_NAMES[mode]}`;
  els.themeBtn.setAttribute('aria-label', label);
  els.themeBtn.title = label;
  for (const item of itemsOf(els.modeMenu)) item.setAttribute('aria-checked', String(item.dataset.mode === mode));
}

// 메뉴를 열고 고른 항목에 포커스를 둔다.
function openModeMenu() {
  els.modeMenu.hidden = false;
  els.themeBtn.setAttribute('aria-expanded', 'true');
  itemsOf(els.modeMenu).find((item) => item.getAttribute('aria-checked') === 'true').focus();
}

// returnFocus: 닫은 뒤 버튼으로 포커스를 돌릴지
function closeModeMenu(returnFocus) {
  if (els.modeMenu.hidden) return;
  els.modeMenu.hidden = true;
  els.themeBtn.setAttribute('aria-expanded', 'false');
  if (returnFocus) els.themeBtn.focus();
}

function onModeKeydown(event) {
  const items = itemsOf(els.modeMenu);
  const index = items.indexOf(document.activeElement);
  switch (event.key) {
    case 'ArrowDown': items[(index + 1) % items.length].focus(); break;
    case 'ArrowUp': items.at(index - 1).focus(); break;
    case 'Home': items[0].focus(); break;
    case 'End': items.at(-1).focus(); break;
    case 'Escape': closeModeMenu(true); break;
    // Tab: 버튼으로 돌린 뒤 브라우저 기본 동작이 그다음(또는 이전) 요소로 옮긴다.
    case 'Tab': closeModeMenu(true); return;
    default: return;
  }
  event.preventDefault();
}

function bindModeMenu() {
  els.themeBtn.addEventListener('click', () => (els.modeMenu.hidden ? openModeMenu() : closeModeMenu(true)));
  els.themeBtn.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    openModeMenu();
  });
  els.modeMenu.addEventListener('keydown', onModeKeydown);
  els.modeMenu.addEventListener('pointermove', (event) => {
    const item = event.target.closest('[data-mode]');
    if (item && item !== document.activeElement) item.focus();
  });
  els.modeMenu.addEventListener('click', (event) => {
    const item = event.target.closest('[data-mode]');
    if (!item) return;
    closeModeMenu(true);
    save(STORAGE_KEYS.theme, item.dataset.mode);
    applyTheme();
  });
  document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('.mode')) closeModeMenu(false);
  });
  // 다른 탭에서 바꾸면 이 탭도 따라간다.
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEYS.theme) applyTheme();
  });
}

// ---------------------------------------------------------------------------
// 더 보기(⋮) 메뉴(위 막대 맨 오른쪽): [수면 타이머 ›] [테마 ›] [페이지 공유] [앱 설치] [k-iradio 정보]. › 줄은 하위 메뉴를 왼쪽에 펼친다.
// 테마(색 묶음)는 화면 모드(라이트 / 다크, 위)와 따로 정한다. 화면 모드는 메뉴 밖 버튼으로 둔다.
// CSS의 기본 팔레트가 파랑이고, 다른 테마면 <html data-skin="orange">처럼 이름을 넣는다. 기본이면 속성을 지운다.
// 저장된 값은 첫 화면 깜빡임을 막으려고 index.html <head>의 짧은 스크립트가 먼저 적용한다.
// 키보드는 WAI-ARIA 메뉴 버튼 방식: ↑↓·Home·End로 옮기고, › 줄에서 Enter·Space·←·→로 하위 메뉴를 열고,
// 하위 메뉴에서 Esc·←·→로 그 줄로 돌아온다. Esc(위 메뉴)·Tab·바깥 누르기로 모두 닫는다.
// ---------------------------------------------------------------------------

const SKINS = ['blue', 'orange'];
const DEFAULT_SKIN = 'blue';
const SUBMENU_GAP = 4; // 위 메뉴와 하위 메뉴 사이(px)
const SUBMENU_EDGE = 8; // 하위 메뉴와 화면 가장자리 사이(px)
const SUBMENU_CLOSE_MS = 250; // 다른 줄에 마우스를 올린 뒤 하위 메뉴를 바꾸거나 닫기까지. 대각선으로 옮겨 갈 틈을 준다.
const SUBMENUS = new Map([
  [els.themeItem, els.themeMenu],
  [els.sleepItem, els.sleepMenu],
]); // › 줄 → 하위 메뉴

// 저장된 테마. 고른 적이 없거나 모르는 값이면 기본(파랑).
function savedSkin() {
  const skin = load(STORAGE_KEYS.skin);
  return SKINS.includes(skin) ? skin : DEFAULT_SKIN;
}

function applySkin() {
  const skin = savedSkin();
  if (skin === DEFAULT_SKIN) delete document.documentElement.dataset.skin;
  else document.documentElement.dataset.skin = skin;
  for (const item of els.themeMenu.querySelectorAll('[data-value]')) {
    item.setAttribute('aria-checked', String(item.dataset.value === skin));
  }
}

// 메뉴에 보이는 줄
function itemsOf(menu) {
  return [...menu.querySelectorAll('[role^="menuitem"]')].filter((item) => !item.hidden);
}

// 앱 설치(04 ADR-40). 브라우저가 설치할 수 있다고 알리면(beforeinstallprompt) "앱 설치" 줄을 보인다.
// 아이폰·아이패드는 그 이벤트가 없어 "홈 화면에 추가" 줄에서 방법을 안내한다. 다른 앱 속 브라우저는 뺀다.
let installPrompt = null;
function setInstallPrompt(event) {
  installPrompt = event;
  els.installItem.hidden = !event;
}

function bindInstall() {
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (installed) return;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault(); // 브라우저가 스스로 띄우는 안내 대신 메뉴에서 연다
    setInstallPrompt(event);
  });
  window.addEventListener('appinstalled', () => setInstallPrompt(null));
  const ua = navigator.userAgent;
  els.addHomeItem.hidden = !(IS_IOS && /Safari\//.test(ua) && !/KAKAOTALK|NAVER|DaumApps|Instagram|FBAN|FBAV/i.test(ua));
}

// 받은 이벤트로는 설치 창을 한 번만 띄울 수 있다. 취소하면 브라우저가 다시 알릴 때 줄이 다시 나온다.
// 삼성 인터넷이 만든 앱은 Play 프로텍트가 "안전하지 않은 앱"으로 막아서 Chrome으로 안내한다(04 ADR-40).
function installApp() {
  if (/SamsungBrowser/.test(navigator.userAgent)) {
    showToast('Chrome에서 이 페이지를 열고 "앱 설치"를 누르세요', 6000);
    return;
  }
  const event = installPrompt;
  setInstallPrompt(null);
  event?.prompt().catch(() => {});
}

// k-iradio 정보 창(04 ADR-42). ×·바깥 누르기로 닫고, Esc는 브라우저가 닫는다. <dialog>를 모르면(iOS 15.3 이하) 줄을 숨긴다.
function bindAbout() {
  els.aboutItem.hidden = !els.aboutDialog.showModal;
  els.aboutClose.addEventListener('click', () => els.aboutDialog.close());
  els.aboutDialog.addEventListener('click', (event) => {
    if (event.target === els.aboutDialog) els.aboutDialog.close();
  });
}

// 터치 기기는 OS 공유 창, 그 밖(PC)은 주소 복사. 공유 창을 그냥 닫으면(AbortError) 아무것도 하지 않는다.
async function sharePage() {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ title: SITE_TITLE, url: SHARE_URL });
      return;
    } catch (err) {
      if (err.name === 'AbortError') return;
    }
  }
  showToast((await copyText(SHARE_URL)) ? '페이지 주소를 복사했습니다' : '복사하지 못했습니다');
}

// 메뉴를 열고 포커스를 둔다. which: 'first' | 'last'
function openMenu(which = 'first') {
  els.moreMenu.hidden = false;
  els.moreBtn.setAttribute('aria-expanded', 'true');
  const items = itemsOf(els.moreMenu);
  (which === 'last' ? items.at(-1) : items[0]).focus();
}

// returnFocus: 닫은 뒤 ⋮ 버튼으로 포커스를 돌릴지(바깥을 눌러 닫을 때는 돌리지 않는다)
function closeMenu(returnFocus) {
  if (els.moreMenu.hidden) return;
  closeSubmenu(false);
  els.moreMenu.hidden = true;
  els.moreBtn.setAttribute('aria-expanded', 'false');
  if (returnFocus) els.moreBtn.focus();
}

// 하위 메뉴: 첫 줄이 › 줄과 같은 높이, 위 메뉴 왼쪽에 둔다. 왼쪽(좁은 폰)이나 아래(가로로 든 폰)가 모자라면 화면 안으로 당긴다.
function placeSubmenu(item, sub) {
  const inset = parseFloat(getComputedStyle(sub).paddingTop) + sub.clientTop;
  const top = els.moreMenu.offsetTop + els.moreMenu.clientTop + item.offsetTop - els.moreMenu.scrollTop - inset;
  sub.style.top = `${top}px`;
  const below = sub.getBoundingClientRect().bottom - (window.innerHeight - SUBMENU_EDGE);
  if (below > 0) sub.style.top = `${top - below}px`;
  const right = els.moreMenu.offsetWidth + SUBMENU_GAP;
  sub.style.right = `${right}px`;
  const overflow = SUBMENU_EDGE - sub.getBoundingClientRect().left;
  if (overflow > 0) sub.style.right = `${right - overflow}px`;
}

let openParent = null; // 하위 메뉴가 열린 › 줄
let submenuCloseTimer = null;
function cancelSubmenuClose() {
  clearTimeout(submenuCloseTimer);
  submenuCloseTimer = null;
}

// focusItem: 하위 메뉴의 고른 항목으로 포커스를 옮길지(마우스를 올려 열 때는 › 줄에 둔다). 쓸 수 없는 줄은 열지 않는다.
function openSubmenu(item, focusItem) {
  cancelSubmenuClose();
  if (item.getAttribute('aria-disabled') === 'true') {
    closeSubmenu(false);
    return;
  }
  const sub = SUBMENUS.get(item);
  if (openParent !== item) {
    closeSubmenu(false);
    openParent = item;
    sub.hidden = false;
    item.setAttribute('aria-expanded', 'true');
    placeSubmenu(item, sub);
  }
  if (!focusItem) return;
  const items = itemsOf(sub);
  (items.find((i) => i.getAttribute('aria-checked') === 'true') ?? items[0]).focus();
}

// returnFocus: 닫은 뒤 › 줄로 포커스를 돌릴지
function closeSubmenu(returnFocus) {
  cancelSubmenuClose();
  if (!openParent) return;
  const item = openParent;
  openParent = null;
  SUBMENUS.get(item).hidden = true;
  item.setAttribute('aria-expanded', 'false');
  if (returnFocus) item.focus();
}

// 다른 줄에 올린 뒤 SUBMENU_CLOSE_MS가 지나면: 지금 포커스된 줄이 › 줄이면 그 하위 메뉴로 바꾸고, 아니면 닫는다.
function switchSubmenu() {
  submenuCloseTimer = null;
  const item = document.activeElement;
  if (SUBMENUS.has(item)) openSubmenu(item, false);
  else closeSubmenu(false);
}

function onMenuKeydown(event) {
  const menu = event.currentTarget;
  const isSub = menu !== els.moreMenu;
  const items = itemsOf(menu);
  const index = items.indexOf(document.activeElement);
  const moveTo = (i) => {
    if (!isSub) closeSubmenu(false);
    items[(i + items.length) % items.length].focus();
  };
  switch (event.key) {
    case 'ArrowDown': moveTo(index + 1); break;
    case 'ArrowUp': moveTo(index - 1); break;
    case 'Home': moveTo(0); break;
    case 'End': moveTo(items.length - 1); break;
    case 'ArrowLeft':
    case 'ArrowRight':
      if (isSub) closeSubmenu(true);
      else if (SUBMENUS.has(document.activeElement)) openSubmenu(document.activeElement, true);
      else return;
      break;
    case 'Escape':
      if (isSub) closeSubmenu(true);
      else closeMenu(true);
      break;
    // Tab: ⋮ 버튼으로 돌린 뒤 브라우저 기본 동작이 그다음(또는 이전) 요소로 옮긴다.
    case 'Tab': closeMenu(true); return;
    default: return;
  }
  event.preventDefault();
}

function bindMoreMenu() {
  els.moreBtn.addEventListener('click', () => (els.moreMenu.hidden ? openMenu() : closeMenu(true)));
  els.moreBtn.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    openMenu(event.key === 'ArrowDown' ? 'first' : 'last');
  });
  els.moreMenu.addEventListener('keydown', onMenuKeydown);

  // 마우스를 올린 줄로 포커스를 옮겨 강조 줄이 하나만 보이게 한다. 하위 메뉴가 닫혀 있으면 › 줄에 올릴 때 바로 열고,
  // 다른 하위 메뉴가 열려 있으면 SUBMENU_CLOSE_MS 뒤에 바꾼다(그 사이 열린 하위 메뉴로 들어가면 그대로).
  els.moreMenu.addEventListener('pointermove', (event) => {
    const item = event.target.closest('[role^="menuitem"]');
    if (!item) return;
    if (item !== document.activeElement) item.focus();
    if (item === openParent) cancelSubmenuClose();
    else if (!openParent) {
      if (SUBMENUS.has(item)) openSubmenu(item, false);
    } else if (!submenuCloseTimer) submenuCloseTimer = setTimeout(switchSubmenu, SUBMENU_CLOSE_MS);
  });
  for (const sub of SUBMENUS.values()) {
    sub.addEventListener('keydown', onMenuKeydown);
    sub.addEventListener('pointermove', (event) => {
      cancelSubmenuClose();
      const item = event.target.closest('[role^="menuitem"]');
      if (item && item !== document.activeElement) item.focus({ preventScroll: true });
    });
  }

  els.moreMenu.addEventListener('click', (event) => {
    const item = event.target.closest('[role^="menuitem"]');
    if (item?.getAttribute('aria-disabled') === 'true') {
      closeSubmenu(false);
      showToast(item.title); // 터치에는 툴팁이 없다
    } else if (SUBMENUS.has(item)) openSubmenu(item, true);
    else if (item === els.shareItem) {
      closeMenu(true);
      sharePage();
    } else if (item === els.installItem) {
      closeMenu(true);
      installApp();
    } else if (item === els.addHomeItem) {
      closeMenu(true);
      showToast('공유 버튼 → "홈 화면에 추가"를 누르세요', 6000);
    } else if (item === els.aboutItem) {
      closeMenu(true);
      els.aboutDialog.showModal();
    }
  });
  els.themeMenu.addEventListener('click', (event) => {
    const item = event.target.closest('[data-value]');
    if (!item) return;
    closeMenu(true);
    save(STORAGE_KEYS.skin, item.dataset.value);
    applySkin();
  });
  els.sleepMenu.addEventListener('click', (event) => {
    const item = event.target.closest('[data-minutes]');
    if (!item) return;
    closeMenu(true);
    setSleep(Number(item.dataset.minutes), item.textContent);
  });
  document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('.more')) closeMenu(false);
  });
  window.addEventListener('resize', () => {
    if (openParent) placeSubmenu(openParent, SUBMENUS.get(openParent));
  });
  // 다른 탭에서 바꾸면 이 탭도 따라간다.
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEYS.skin) applySkin();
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
  interrupted: '다른 소리 때문에 멈춤',
  stopped: '정지됨',
  error: '이 채널은 지금 재생할 수 없습니다',
};

function setPhase(phase, message) {
  state.phase = phase;
  if (phase !== 'interrupted') state.resumeOnReturn = false;
  if (phase === 'idle' || phase === 'stopped' || phase === 'error') {
    stopNowPlaying();
    clearSleep(); // 수면 타이머는 재생 중에만 센다
  }
  els.nowStatus.textContent = message ?? (phase === 'playing' && state.bora ? '보이는 라디오 재생 중' : PHASE_TEXT[phase]);
  els.nowStatus.classList.toggle('is-playing', phase === 'playing');
  els.nowStatus.classList.toggle('is-error', phase === 'error');
  updateControls();
}

// 주파수 문구. list: [{ band: 'FM' | 'AM', value: '101.5', area: '제주', region? }]
//   currentFreq 지금 채널의 주파수. 전국 채널(region이 있는 항목)은 고른 권역의 것만
//   freqTexts   긴 것부터: 모두("FM 101.5 · 98.5MHz", 2개까지) → 대표와 개수("FM 105.1MHz 외 2") → 단위 없이("FM 105.1 외 2")
//   freqDetail  지역과 함께 모두: "제주 FM 101.5MHz · 서귀포 FM 98.5MHz"
const FREQ_UNIT = { FM: 'MHz', AM: 'kHz' };
const FREQ_LONG_MAX = 2;

const currentFreq = () => (state.station?.freq ?? []).filter((f) => !f.region || f.region === state.region);

function freqTexts(list) {
  const all = list
    .map((f, i) => `${list[i - 1]?.band === f.band ? '' : `${f.band} `}${f.value}${list[i + 1]?.band === f.band ? '' : FREQ_UNIT[f.band]}`)
    .join(' · ');
  const [first] = list;
  const more = list.length > 1 ? ` 외 ${list.length - 1}` : '';
  const texts = [`${first.band} ${first.value}${FREQ_UNIT[first.band]}${more}`, `${first.band} ${first.value}${more}`];
  return [...new Set(list.length <= FREQ_LONG_MAX ? [all, ...texts] : texts)];
}

function freqDetail(list) {
  return list
    .map((f, i) => `${list[i - 1]?.area === f.area ? '' : `${f.area} `}${f.band} ${f.value}${FREQ_UNIT[f.band]}`)
    .join(' · ');
}

// 상태 뒤에 수면 타이머 남은 시간과 주파수를 붙인다. 남은 시간은 한 줄에 안 들어가면 숨긴다(320px의 보이는 라디오).
// 주파수는 남은 자리에 들어가는 가장 긴 문구를 쓰고, 다 안 들어가거나 오류일 때는 숨긴다.
function renderFreq() {
  const metaRight = () => els.nowMeta.getBoundingClientRect().right;
  els.sleepChip.hidden = !els.sleepChipText.textContent;
  if (!els.sleepChip.hidden && els.sleepChip.getBoundingClientRect().right > metaRight()) els.sleepChip.hidden = true;
  const list = currentFreq();
  els.nowFreq.hidden = list.length === 0 || state.phase === 'error';
  if (els.nowFreq.hidden) return;
  els.nowFreq.title = freqDetail(list);
  const fits = (text) => {
    els.nowFreq.textContent = text;
    return els.nowFreq.getBoundingClientRect().right <= metaRight();
  };
  if (!freqTexts(list).some(fits)) els.nowFreq.hidden = true;
}

function updateControls() {
  const { station } = state;
  const active = isActive();

  els.toggleBtn.disabled = !station;
  els.toggleBtn.classList.toggle('is-active', active);
  els.toggleBtn.setAttribute('aria-label', active ? '정지' : '재생');

  els.now.classList.toggle('is-empty', !station);
  setTicker(els.nowTitle, station ? station.name : '채널을 선택해 주세요');
  renderNowPlaying(); // 채널이 바뀌면 둘째 줄(설명)도 바뀐다
  renderSleep();
  renderFreq();
  document.title = station && state.phase !== 'idle' ? `${station.name} | k-iradio` : SITE_TITLE;

  els.copyBtn.hidden = !station;
  els.copyBtn.disabled = !state.url;
  const page = station?.timetable || station?.home; // 편성표가 먼저(04 ADR-35)
  els.homeLink.hidden = !page;
  if (page) {
    els.homeLink.classList.toggle('is-timetable', page === station.timetable);
    els.homeLink.href = page.url;
    els.homeLink.title = page.label;
    els.homeLink.setAttribute('aria-label', `${page.label}, 새 탭에서 열림`);
  }
  els.boraBtn.hidden = !station;
  renderBoraButton();
  renderPipButton();

  for (const card of els.channelList.querySelectorAll('.channel')) {
    card.setAttribute('aria-current', String(card.dataset.id === station?.id));
  }

  if ('mediaSession' in navigator) {
    navigator.mediaSession.playbackState = active ? 'playing' : station ? 'paused' : 'none';
  }
}

// Ctrl·⌘·Shift·Alt·가운데 누르기는 링크를 새 탭·새 창으로 여는 브라우저 동작이라 가로채지 않는다.
const opensElsewhere = (event) => event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey;

function renderTabs() {
  els.regionTabs.replaceChildren(
    ...state.regions.map((region, i) => {
      const tab = document.createElement('a'); // 권역 페이지 링크. 그냥 누르면 이동하지 않고 목록만 바꾼다.
      tab.href = i ? `/region/${region.id}` : '/';
      tab.textContent = region.name;
      tab.setAttribute('aria-current', String(region.id === state.region));
      tab.addEventListener('click', (event) => {
        if (opensElsewhere(event)) return;
        event.preventDefault();
        selectRegion(region.id);
      });
      return tab;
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
      const card = document.createElement('a'); // 채널 페이지 링크. 그냥 누르면 이동하지 않고 재생한다(bindEvents).
      card.className = 'channel';
      card.href = `/ch/${station.id}`;
      card.dataset.id = station.id;
      const label = document.createElement('span');
      label.className = 'channel-label';
      const head = document.createElement('span');
      head.className = 'channel-head';
      const name = document.createElement('span');
      name.className = 'channel-name';
      name.textContent = station.name;
      head.append(name);
      label.append(head);
      if (station.desc) {
        // ' · ' 사이에서만 줄을 바꾸도록 덩어리마다 span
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
      card.append(label);
      const httpBlocked = HTTPS_PAGE && station.httpOnly;
      if (httpBlocked) {
        card.classList.add('is-http');
        card.title = '새 탭에서 재생됩니다';
      }
      // 배지는 이름 첫 줄 오른쪽. 새 탭으로 여는 채널은 아이콘, 보이는 라디오는 글자.
      if (httpBlocked || station.video || station.hasBora) {
        const badge = document.createElement('span');
        badge.className = 'badge';
        if (httpBlocked) {
          badge.classList.add('is-icon');
          badge.innerHTML = NEW_TAB_ICON;
          badge.setAttribute('role', 'img');
          badge.setAttribute('aria-label', '새 탭에서 열림');
        } else {
          badge.textContent = '보이는';
        }
        head.append(badge);
      }
      grid.append(card);
    }

    section.append(heading, grid);
    sections.push(section);
  }
  els.channelList.replaceChildren(...sections);
  delete PAGE.listWait; // 탭도 renderTabs가 먼저 다시 그렸다
  updateControls();
}

function selectRegion(id) {
  state.region = id;
  save(STORAGE_KEYS.region, id);
  renderTabs();
  renderChannels();
  renderFreq(); // 전국 채널은 권역마다 주파수가 다르다
  window.scrollTo({ top: 0 }); // 탭은 늘 보이므로 스크롤한 채로 바꿀 수 있다. 새 목록은 처음부터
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
  state.started = false;
  progress.waiting = false;
  state.onFatal = null;
  for (const media of [els.audio, els.video]) {
    media.pause();
    media.removeAttribute('src');
    media.load();
  }
  els.video.hidden = true;
}

function startPlayback(media, seq) {
  state.started = true;
  const result = media.play();
  result?.catch((err) => {
    if (seq !== state.seq) return;
    if (err.name === 'NotAllowedError') {
      if (document.hidden) interrupt('', true);
      else setPhase('stopped', '재생 버튼을 눌러 주세요');
    }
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

// 볼륨 슬라이더(0~100%)는 이 페이지의 소리를 기기 음량 안에서 줄인다. 100%가 방송 원래 크기이고 그보다 키울 수는 없다.
// media.volume은 소리 크기에 곱하는 배율인데 귀는 로그로 느끼므로, 위치를 제곱해 배율로 쓴다(50% ≈ -12dB ≈ 절반 크기).
const VOLUME_CURVE = 2;
const volumeGain = (position) => position ** VOLUME_CURVE;
const volumePosition = (gain) => Math.round(gain ** (1 / VOLUME_CURVE) * 100) / 100;
// 미디어 요소에 넣는 배율: 슬라이더 위치에 수면 타이머의 소리 줄임(state.fade)을 곱한다.
const mediaGain = () => volumeGain(Number(els.volume.value) * state.fade);

// 볼륨과 음소거를 두 미디어 요소와 화면에 반영한다. 볼륨 0도 음소거 아이콘으로 보여 준다.
function applyVolume() {
  const volume = Number(els.volume.value);
  const silent = state.muted || volume === 0;
  for (const media of [els.audio, els.video]) {
    media.volume = mediaGain();
    media.muted = state.muted;
  }
  const percent = `${Math.round(volume * 100)}%`;
  els.volume.setAttribute('aria-valuetext', percent);
  els.volume.title = `볼륨 ${percent}${state.muted ? ' (음소거)' : ''}`;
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
  fitPip(useVideo);

  const isHls = url.includes('.m3u8');

  if (isHls && window.Hls?.isSupported()) {
    const hls = new Hls({ lowLatencyMode: false, liveDurationInfinity: true });
    let recovered = false;
    state.hls = hls;

    hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
      // 영상 스트림을 소리로만 들을 때는 가장 낮은 화질만 받는다(EBS FM).
      if (!useVideo && data.levels.some((level) => level.height)) hls.autoLevelCapping = 0;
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

// PC Edge 159는 MP3 생방송을 1분쯤 지나야 재생한다(11 ISS-17). AAC가 있는 채널은 Edge에서만 그 주소를 쓴다.
const EDGE_AAC_URLS = /\bEdg\//.test(navigator.userAgent)
  ? {
      'afn-humphreys': 'https://playerservices.streamtheworld.com/api/livestream-redirect/AFNP_OSNAAC.aac',
      'afn-kunsan': 'https://playerservices.streamtheworld.com/api/livestream-redirect/AFNP_KSNAAC.aac',
    }
  : {};

// 서버에 스트림 주소를 묻는다. 영상이 나오지 않는 시간이면 offAir가 붙은 오류를 던진다.
async function fetchStreamUrl(station, bora, fresh = false) {
  if (EDGE_AAC_URLS[station.id]) return EDGE_AAC_URLS[station.id];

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

  // http:// 스트림은 HTTPS 페이지에서 재생할 수 없다. 주소만 남겨(URL 복사) 안내하고 멈춘다.
  if (HTTPS_PAGE && url.startsWith('http://')) {
    setPhase('error', HTTP_BLOCKED_TEXT);
    return;
  }

  playUrl(url, seq, station.video || bora, () => {
    if (seq !== state.seq) return;
    // 다른 앱의 소리를 끊지 않게, 밀려 있는 동안에는 다시 연결하지 않는다.
    if (state.phase === 'interrupted') {
      stopMedia();
      return;
    }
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
// 방송 정보: 재생을 시작할 때와 프로그램이 끝날 때(program.secondsLeft 뒤) 묻는다.
// 탭이 안 보이면 멈추고 다시 보이면 바로 묻는다.
// 탭이 안 보이는 동안(다른 탭, 창 최소화, 화면 잠금)은 묻지 않고, 다시 보이면 바로 새로 받는다.
// ---------------------------------------------------------------------------

const PROGRAM_END_MARGIN_MS = 5_000; // 방송사 쪽 전환이 늦을 때를 위한 여유
const PROGRAM_STALE_RETRY_MS = 60_000; // 끝난 프로그램이 또 오면
const PROGRAM_UNKNOWN_RETRY_MS = 10 * 60_000; // 끝 시각을 모르거나 실패하면
const SONG_SHOW_MS = 3 * 60_000; // 곡 줄 보이는 시간
const SONG_RECHECK_MS = 10_000; // 곡 다시 묻지 않는 시간

const wantsNowPlaying = (station) =>
  Boolean(station?.hasNowPlaying || (station?.hasBora && state.features.nowPlaying));

// 다음 요청까지 ms. info: 방금 받은 응답 | null(실패). null을 돌려주면 다시 묻지 않는다.
function nextNowPlayingDelay(station, info) {
  if (!station.hasNowPlaying) return null;
  const left = info?.program?.secondsLeft;
  let delay;
  if (typeof left !== 'number') delay = PROGRAM_UNKNOWN_RETRY_MS;
  else if (left <= 0) delay = PROGRAM_STALE_RETRY_MS;
  else delay = left * 1000 + PROGRAM_END_MARGIN_MS;
  return delay;
}

let nowPlayingTimer = null;
let nowPlayingPoll = null; // 지금 채널의 갱신 함수. 탭이 다시 보이면 이어서 부른다.
let songView = null; // 받아 둔 곡(3분) { stationId, text, flipped }. flipped면 둘째 줄은 프로그램 쪽
let songTimer = null; // 곡 줄을 끝내는 타이머
let songChecking = null; // /api/song을 묻는 중인 채널 id, 아니면 null
let lastSong = null; // { stationId, at, result } 마지막 요청. result: 곡 글자 | null(곡 없음) | false(실패)

function clearSongView() {
  clearTimeout(songTimer);
  songTimer = null;
  songView = null;
}

// 흐르는 글자(04 ADR-41): 칸보다 길 때만 .is-ticking을 붙이고, 움직임은 style.css가 한다.
// 같은 글자면 다시 만들지 않아 화면을 다시 그려도 처음부터 흐르지 않는다.
// 스포티파이 화면을 녹화해 잰 값(04 ADR-41)
const TICK_SPEED = 12; // px/초, 일정한 속도
const TICK_DELAY = 1; // 글자가 바뀐 뒤 출발할 때까지(초). style.css의 animation-delay와 같다
const TICK_END = 1; // 왼쪽 끝에서 멈추는 시간(초)

function setTicker(el, text) {
  if (el.querySelector(':scope > .tick')?.textContent !== text) {
    const span = document.createElement('span');
    span.className = 'tick';
    span.textContent = text;
    el.classList.remove('is-ticking');
    el.replaceChildren(span);
  }
  fitTicker(el);
}

// 칸을 넘친 만큼만 왼쪽으로 갔다가 되돌아와 멈춘다. 되돌아올 때는 거꾸로 돌아(alternate) 멈춤이 이어지므로, 한 번 가는 시간에는 끝 멈춤을 절반만 넣는다.
function fitTicker(el) {
  const span = el.querySelector(':scope > .tick');
  if (!span) return;
  // scrollWidth·clientWidth는 정수로 반올림돼, 1px 안쪽으로 넘칠 때 끝 글자가 잘린 채 멈춘다. 소수점까지 잰다.
  const over = span.getBoundingClientRect().width - el.getBoundingClientRect().width;
  const long = over > 0.01;
  if (long) {
    const shift = Math.ceil(over);
    const time = shift / TICK_SPEED + TICK_END / 2;
    const stop = (100 - (TICK_END / 2 / time) * 100).toFixed(2);
    el.style.setProperty('--tick-shift', `${-shift}px`);
    el.style.setProperty('--tick-time', `${time.toFixed(2)}s`);
    el.style.setProperty('--tick-ease', `linear(0 0%, 1 ${stop}% 100%)`);
  }
  el.classList.toggle('is-ticking', long);
}

// 다 흐르고 멈춘 줄을 다시 한 번 흘린다. 흐르는 중이면 그대로 둔다.
function replayTicker(event) {
  const line = event.currentTarget;
  const el = line.querySelector(':scope > button') ?? line;
  const run = el.getAnimations().find((a) => a.animationName === 'tick');
  if (run?.playState !== 'finished') return;
  run.play();
  run.currentTime = TICK_DELAY * 1000;
}

function fitTickers() {
  fitTicker(els.nowTitle);
  fitTicker(els.nowProgram.querySelector('button') ?? els.nowProgram);
}

// 둘째 줄을 누르는 버튼으로 채운다. 같은 종류의 버튼이 있으면 그대로 쓴다.
function setLineButton(kind, text, title, label) {
  const line = els.nowProgram;
  let button = line.querySelector(`button.${kind}`);
  if (!button) {
    button = document.createElement('button');
    button.className = kind;
    button.type = 'button';
    line.classList.remove('is-ticking');
    line.replaceChildren(button);
  }
  button.title = title;
  button.setAttribute('aria-label', label);
  line.title = '';
  setTicker(button, text);
}

// 지금 곡 보기 아이콘(04 ADR-33). 누를 수 있으면 보통 색, 아니면 비활성. 곡 정보를 끈 서버면 숨긴다.
function renderSongButton() {
  const { station } = state;
  els.songBtn.hidden = !station || !state.features.song;
  if (els.songBtn.hidden) return;
  let label = '지금 나오는 곡 보기';
  if (songChecking) label = '곡 확인 중';
  else if (!station.hasSong) label = '곡 정보를 주지 않는 채널입니다';
  else if (!isActive()) label = '재생 중에 볼 수 있습니다';
  els.songBtn.disabled = label !== '지금 나오는 곡 보기';
  els.songBtn.setAttribute('aria-label', label);
  els.songBtn.title = label;
}

// 둘째 줄은 늘 자리를 둔다(재생 영역 높이 고정, 04 ADR-29). 곡 줄 → 확인 중 → 프로그램 → 설명.
// 받아 둔 곡이 있으면 곡 줄과 프로그램 줄 모두 누르는 버튼이다(07 §4).
function renderNowPlaying() {
  renderSongButton();
  const { station, nowPlaying } = state;
  const line = els.nowProgram;
  const held = Boolean(songView && songView.stationId === station?.id && isActive());
  const checking = !(held && !songView.flipped) && songChecking !== null && songChecking === station?.id && isActive();
  line.classList.toggle('is-checking', checking);
  line.classList.remove('is-desc');
  if (held && !songView.flipped) {
    const { text } = songView;
    setLineButton('song-now', `♪ ${text}`, `♪ ${text}\n누르면 프로그램 이름`, `지금 곡 ${text}, 누르면 프로그램 이름 보기`);
    return;
  }
  if (checking) {
    setTicker(line, '♪ 확인 중…');
    line.title = '';
    return;
  }
  const { program } = nowPlaying && nowPlaying.stationId === station?.id ? nowPlaying : {};
  const programText = program ? [program.title, program.host].filter(Boolean).join(' · ') : '';
  const fallback = !programText;
  const text = fallback ? (station ? station.desc ?? '' : '방송을 누르면 바로 재생됩니다') : programText;
  const time = program?.start && program?.end ? ` (${program.start}~${program.end})` : '';
  line.classList.toggle('is-desc', fallback);
  if (held) {
    setLineButton('program-now', text, `${text}${time}\n누르면 지금 곡`, `${text}, 누르면 지금 곡 보기`);
    return;
  }
  setTicker(line, text);
  line.title = programText ? programText + time : '';
}

// 받아 둔 곡이 있으면 둘째 줄을 누를 때마다 곡 ↔ 프로그램. 묻지 않고 3분도 새로 세지 않는다.
function flipSongLine() {
  if (!songView) return;
  songView.flipped = !songView.flipped;
  renderNowPlaying();
}

function showSongResult(result, fresh) {
  if (typeof result === 'string' && (fresh || !songView)) {
    clearSongView();
    songView = { stationId: state.station.id, text: result, flipped: false };
    songTimer = setTimeout(() => {
      songView = null;
      songTimer = null;
      renderNowPlaying();
      updateMediaSession();
    }, SONG_SHOW_MS);
  } else if (typeof result === 'string') {
    songView.flipped = false; // 프로그램 쪽에 넘겨 둔 곡을 다시 보인다
  }
  if (result === null) {
    showToast('지금 나오는 곡 정보가 없습니다');
  } else if (result === false) {
    showToast('곡 정보를 가져오지 못했습니다');
  }
  renderNowPlaying();
  updateMediaSession();
}

async function checkSong() {
  const station = state.station;
  if (!station?.hasSong || songChecking || !isActive()) return;
  if (lastSong && lastSong.stationId === station.id && Date.now() - lastSong.at < SONG_RECHECK_MS) {
    showSongResult(lastSong.result, false);
    return;
  }
  clearSongView();
  songChecking = station.id;
  const at = Date.now();
  renderNowPlaying();
  updateMediaSession();
  let result;
  try {
    const res = await fetch('/api/song/' + encodeURIComponent(station.id));
    result = res.ok ? ((await res.json()).song ?? null) : false;
  } catch {
    result = false;
  }
  songChecking = null;
  lastSong = { stationId: station.id, at, result };
  if (state.station?.id !== station.id || !isActive()) {
    renderNowPlaying();
    return;
  }
  showSongResult(result, true);
}

let boraChecking = false; // 전환 버튼을 눌러 영상 주소를 받는 중

// 아이콘은 바꿀 쪽을 보인다(듣는 중이면 영상, 영상이면 소리). 안 나오는 시간이나 보이는 라디오가
// 없는 채널이면 비활성, 아니면 보통 색. 강조색은 쓰지 않는다(04 ADR-22·ADR-28·ADR-33).
function renderBoraButton() {
  const { station, nowPlaying } = state;
  if (!station) return;
  const onAir = nowPlaying && nowPlaying.stationId === station.id ? nowPlaying.bora : null;
  const known = !state.bora && typeof onAir === 'boolean';
  const label = !station.hasBora
    ? station.video ? '영상 채널입니다' : '보이는 라디오가 없는 채널입니다'
    : state.bora ? '일반 라디오로 전환'
    : known && onAir ? '보이는 라디오로 전환 (지금 방송 중)'
    : known ? '지금은 보이는 라디오 방송 시간이 아닙니다'
    : '보이는 라디오로 전환';
  els.boraBtn.classList.toggle('is-video', state.bora || Boolean(station.video));
  els.boraBtn.disabled = !station.hasBora || boraChecking || (known && !onAir);
  els.boraBtn.setAttribute('aria-label', label);
  els.boraBtn.title = label;
}

function stopNowPlaying() {
  clearTimeout(nowPlayingTimer);
  nowPlayingTimer = null;
  nowPlayingPoll = null;
  const hadSong = songView !== null;
  clearSongView();
  if (state.nowPlaying || hadSong) {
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
  if (songView && songView.stationId !== station?.id) clearSongView();
  if (!wantsNowPlaying(station)) return;

  const poll = async () => {
    nowPlayingTimer = null;
    let info = null;
    try {
      const res = await fetch(`/api/nowplaying/${encodeURIComponent(station.id)}`);
      if (res.ok) info = await res.json();
    } catch {
      // 보이던 정보를 둔다.
    }
    if (seq !== state.seq) return;
    if (info) {
      state.nowPlaying = { stationId: station.id, ...info };
      renderNowPlaying();
      renderBoraButton();
      updateMediaSession();
    }
    // 탭도 작은 창도 안 보이면 다음 차례를 잡지 않는다. 다시 보이면 onVisibilityChange가 이어서 부른다.
    const delay = nextNowPlayingDelay(station, info);
    if (!pageHidden() && delay !== null) {
      clearTimeout(nowPlayingTimer); // 타이머는 언제나 하나만 둔다.
      nowPlayingTimer = setTimeout(poll, delay);
    }
  };
  nowPlayingPoll = poll;
  poll();
}

function onVisibilityChange() {
  if (pip.win) return; // 작은 창이 보이는 동안은 갱신을 그대로 이어 간다.
  if (document.hidden) {
    // 갱신만 멈추고 보이던 정보는 그대로 둔다.
    clearTimeout(nowPlayingTimer);
    nowPlayingTimer = null;
  } else {
    if (nowPlayingPoll) {
      clearTimeout(nowPlayingTimer);
      nowPlayingPoll();
    }
    if (state.sleepEnd) sleepTick(); // 숨긴 동안 타이머가 멈췄으면(휴대폰 잠금) 지금 시각으로 다시 잰다
    if (state.resumeOnReturn) tune(state.station, state.bora);
    else checkFrozen(FROZEN_RETURN_MS);
  }
}

// 앱이 부르지 않은 멈춤(다른 앱의 소리, 이어폰 빠짐, 영상 자체 버튼). 규칙은 07 §6
function onMediaPause(media) {
  if (media !== state.media || !state.started || !media.paused || media.ended || !isActive()) return;
  const byUser = media === els.video && !pageHidden();
  // 연결을 남겨 두면 아이폰 잠금 화면의 재생바가 소리 없이 계속 움직인다.
  if (IS_IOS && !byUser) stopMedia();
  interrupt(byUser && '일시정지됨', !byUser);
}

// 아이폰은 소리가 막혀도 playing을 알릴 때가 있어, 재생 위치가 움직이는지로 재생을 확인한다.
const FROZEN_CHECK_MS = 1_000;
const FROZEN_MS = 3_000; // 이만큼 그대로면 막힌 것으로 본다
const FROZEN_RETURN_MS = 1_000; // 화면으로 돌아온 순간의 기준
const PROGRESS_MIN = 0.2; // 초
const progress = { waiting: false, time: 0, at: 0, retried: false };

function onPlaying(media) {
  if (media !== state.media) return;
  Object.assign(progress, { waiting: true, time: media.currentTime, at: Date.now() });
}

function onProgress(media) {
  if (media !== state.media || media.paused || Math.abs(media.currentTime - progress.time) < PROGRESS_MIN) return;
  progress.time = media.currentTime;
  progress.at = Date.now();
  if (!progress.waiting) return;
  progress.waiting = false;
  progress.retried = false;
  setPhase('playing');
}

// 막혔으면 화면이 보일 때 한 번만 다시 연결하고, 아니면 멈춘다. limit: ms
function checkFrozen(limit = FROZEN_MS) {
  const { media } = state;
  if (!media || !state.started || media.paused || media.readyState < 3) {
    progress.at = Date.now();
    return;
  }
  onProgress(media);
  if (Date.now() - progress.at < limit) return;
  const hidden = pageHidden();
  if (!hidden && !progress.retried) {
    progress.retried = true;
    tune(state.station, state.bora);
    return;
  }
  progress.retried = false;
  state.seq++;
  stopMedia();
  interrupt(!hidden && '재생 버튼을 눌러 주세요', hidden);
}

// resume: 화면으로 돌아오면 다시 재생할지
function interrupt(message, resume) {
  setPhase('interrupted', message || undefined);
  state.resumeOnReturn = resume;
}

// 소리가 나고 있을 때 온 것만 사용자의 정지로 본다. 아이폰은 소리가 밀릴 때와 잠든 페이지가 깨어날 때도 pause를 보낸다.
function onPauseAction() {
  if (state.phase === 'playing') {
    if (state.media?.paused) onMediaPause(state.media);
    else pauseStream();
  } else if (state.phase === 'loading' && pageHidden()) {
    state.seq++;
    stopMedia();
    interrupt('', true);
  }
}

// 정지하되 미디어의 src는 남긴다. 지우면 안드로이드에서 OS 미디어 컨트롤이 사라진다. 다음 재생 때 새로 연결한다.
function pauseStream() {
  const { media } = state;
  if (IS_IOS || !media) {
    stop();
    return;
  }
  state.seq++;
  state.hls?.stopLoad();
  state.media = null;
  state.started = false;
  progress.waiting = false;
  media.pause();
  els.video.hidden = true;
  setPhase('stopped');
}

function stop(message) {
  state.seq++;
  stopMedia();
  setPhase('stopped', message);
}

// ---------------------------------------------------------------------------
// 수면 타이머(⋮ › 수면 타이머): 마지막 1분(SLEEP_FADE_MS) 동안 남은 시간을 초로 세면서 소리를 줄이고 정지한다.
// 재생 중(연결 중 포함)에만 켤 수 있고, 채널을 바꿔도 이어서 센다. 정지·오류면 꺼진다(setPhase). 저장하지 않는다.
// 남은 시간은 ⋮ 메뉴 줄과 상태 줄에 분 단위(올림), 마지막 1분은 초 단위로 보인다. 상태 줄에 다 안 들어가면 숨긴다(renderFreq).
// 숨긴 탭에서 타이머가 늦게 불려도 시각으로 다시 잰다.
// 아이폰·아이패드는 페이지가 음량을 바꿀 수 없어(CAN_SET_VOLUME) 줄이지 않고, 초만 세다가 정지한다.
// ---------------------------------------------------------------------------

const SLEEP_FADE_MS = 60_000;
const SLEEP_FADE_STEP_MS = 250;
const SLEEP_STOPPED_TEXT = '수면 타이머로 정지됨';
let sleepTimer = null;

// 남은 시간 글자: 분만 쓰고(올림, "28분", "90분") 마지막 1분은 초로 센다("60초" → "1초"). 좁은 상태 줄에 들어간다.
const sleepText = (ms) => (ms > SLEEP_FADE_MS ? `${Math.ceil(ms / 60_000)}분` : `${Math.ceil(ms / 1000)}초`);

const clockText = (time) => {
  const d = new Date(time);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// 메뉴 줄(쓸 수 있는지, 남은 시간), 고른 항목(✓), 상태 줄의 남은 시간 글자(보일지는 renderFreq가 정한다)
function renderSleep() {
  const usable = isActive() || state.phase === 'interrupted';
  els.sleepItem.setAttribute('aria-disabled', String(!usable));
  els.sleepItem.title = usable ? '' : '재생 중에 쓸 수 있습니다';
  if (!usable && openParent === els.sleepItem) closeSubmenu(false);
  for (const item of els.sleepMenu.querySelectorAll('[data-minutes]')) {
    item.setAttribute('aria-checked', String(Number(item.dataset.minutes) === state.sleepMinutes));
  }
  const on = state.sleepEnd > 0;
  els.sleepLeft.hidden = !on;
  if (!on) {
    els.sleepItem.removeAttribute('aria-label');
    els.sleepChipText.textContent = '';
    return;
  }
  const text = sleepText(state.sleepEnd - Date.now());
  els.sleepLeft.textContent = text;
  els.sleepChipText.textContent = text;
  els.sleepItem.setAttribute('aria-label', `수면 타이머, ${text} 남음`);
  els.sleepChip.setAttribute('aria-label', `수면 타이머 ${text} 남음`);
  els.sleepChip.title = `${clockText(state.sleepEnd)}에 정지합니다`;
}

// minutes: 0이면 끈다. label: 고른 항목 글자("1시간 30분"). 같은 시간을 다시 고르면 처음부터 센다.
function setSleep(minutes, label) {
  state.sleepMinutes = minutes;
  state.sleepEnd = minutes ? Date.now() + minutes * 60_000 : 0;
  showToast(minutes ? `${label} 뒤에 정지합니다` : '수면 타이머를 껐습니다');
  sleepTick();
}

// 남은 시간을 다시 재서 화면·소리를 맞추고, 다음에 바뀔 때(분이 바뀜, 마지막 1분의 단계, 끝)를 잡는다.
function sleepTick() {
  clearTimeout(sleepTimer);
  sleepTimer = null;
  if (!state.sleepEnd) {
    clearSleep();
    return;
  }
  const left = state.sleepEnd - Date.now();
  if (left <= 0) {
    stop(SLEEP_STOPPED_TEXT); // setPhase가 clearSleep을 부른다
    return;
  }
  const ending = left <= SLEEP_FADE_MS;
  const fade = ending && CAN_SET_VOLUME ? left / SLEEP_FADE_MS : 1;
  if (fade !== state.fade) {
    state.fade = fade;
    applyVolume();
  }
  const shown = els.sleepChipText.textContent;
  renderSleep();
  if (els.sleepChipText.textContent !== shown) renderFreq(); // 글자 폭이 바뀌면 주파수 문구를 다시 고른다
  const nextMinute = ((left - 1) % 60_000) + 1; // 마지막 분이 바뀔 때가 곧 줄이기 시작이다
  const next = ending ? Math.min(SLEEP_FADE_STEP_MS, left) : nextMinute;
  sleepTimer = setTimeout(sleepTick, next);
}

// 타이머를 끄고 소리 줄임을 되돌린다.
function clearSleep() {
  clearTimeout(sleepTimer);
  sleepTimer = null;
  state.sleepEnd = 0;
  state.sleepMinutes = 0;
  if (state.fade !== 1) {
    state.fade = 1;
    applyVolume();
  }
  renderSleep();
  renderFreq();
}

// 정하지 않으면 브라우저가 작은 탭 아이콘을 늘려 검은 바탕에 보여 준다. 모서리는 OS가 깎으므로 네모 전체가 흰 그림을 쓴다.
// 아이폰·Windows·Mac은 홈 화면 아이콘과 같은 76%, 그 밖(안드로이드)은 가장자리가 잘릴 수 있어 64%.
// 안드로이드 태블릿은 User-Agent가 Linux PC로 나올 수 있어 안드로이드인지로 가르지 않는다.
const ARTWORK_NAME = IS_IOS || /Windows|Macintosh/.test(navigator.userAgent) ? 'artwork' : 'maskable';
const MEDIA_ARTWORK = [192, 512].map((n) => ({ src: `/icons/${ARTWORK_NAME}-${n}.png`, sizes: `${n}x${n}`, type: 'image/png' }));

// OS 미디어 컨트롤(잠금 화면 등): 첫 줄은 늘 채널 이름, 둘째 줄은 `프로그램 / ♪ 곡` 중 있는 것(07 §6).
// 곡은 둘째 줄을 프로그램 쪽으로 넘겨 두어도 받아 둔 3분 동안 보인다.
function updateMediaSession() {
  if (!('mediaSession' in navigator)) return;
  const { station } = state;
  if (!station) {
    navigator.mediaSession.metadata = null;
    return;
  }
  const song = songView?.stationId === station.id && `♪ ${songView.text}`;
  const program = state.nowPlaying?.program?.title;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: station.name,
    artist: [program, song].filter(Boolean).join(' / ') || station.group,
    album: '라디오',
    artwork: MEDIA_ARTWORK,
  });
}

function setupMediaSession() {
  if (!('mediaSession' in navigator)) return;
  const handlers = {
    play: () => state.station && !isActive() && tune(state.station, state.bora),
    pause: onPauseAction,
    stop: () => stop(),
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
// 작은 창(04 ADR-37): 재생 영역을 다른 창 위에 뜨는 작은 창(Document Picture-in-Picture)으로 옮긴다.
// 이 API가 있는 브라우저(PC의 Chrome·Edge·Firefox, HTTPS나 localhost)에서만 버튼을 보인다.
// 같은 요소를 옮기므로 버튼과 표시는 그대로 동작한다. 소리 요소는 옮기지 않고 보이는 라디오 영상은 함께 옮긴다.
// 작은 창을 닫으면(창 막대의 탭으로 돌아가기·닫기, 큰 창의 안내 막대) 재생 영역이 제자리(안내 막대 앞)로 돌아온다.
// 큰 창이 안 보여도 작은 창이 열려 있으면 방송 정보를 계속 갱신한다(pageHidden).
// ---------------------------------------------------------------------------

const CAN_PIP = 'documentPictureInPicture' in window;
const PIP_WIDTH = 520;
const PIP_PAD = { block: 12, inline: 14 }; // style.css의 :root.is-pip .player-inner 여백
const pip = { win: null, video: false, opening: false }; // 열린 작은 창, 창 높이가 영상용인지, 여는 중인지

// 큰 창이 안 보이고 작은 창도 없을 때만 숨긴 것으로 본다.
const pageHidden = () => document.hidden && !pip.win;

// 재생 줄 높이 + 위아래 여백. 영상이면 폭에 맞춘 16:9 영상과 그 아래 간격(.video의 margin-bottom)을 더한다.
function pipHeight(video, width) {
  const row = els.playerRow.offsetHeight + PIP_PAD.block * 2;
  return video ? row + Math.round(((width - PIP_PAD.inline * 2) * 9) / 16) + 12 : row;
}

function renderPipButton() {
  els.pipBtn.hidden = !CAN_PIP || !state.station;
}

// 큰 창의 <html> 속성(화면 모드·테마 등)을 작은 창에 그대로 옮긴다.
function syncPipRoot() {
  if (!pip.win) return;
  const root = pip.win.document.documentElement;
  for (const { name } of [...root.attributes]) root.removeAttribute(name);
  for (const { name, value } of document.documentElement.attributes) root.setAttribute(name, value);
  root.classList.add('is-pip');
}

function pipStyles() {
  return [...document.styleSheets]
    .flatMap((sheet) => {
      try {
        return [...sheet.cssRules].map((rule) => rule.cssText);
      } catch {
        return []; // 읽을 수 없는 스타일시트(다른 출처)는 건너뛴다.
      }
    })
    .join('\n');
}

async function openPip() {
  if (pip.win || pip.opening) return; // 두 번 눌러도 한 번만 연다.
  const video = !els.video.hidden;
  let win;
  pip.opening = true;
  try {
    win = await documentPictureInPicture.requestWindow({ width: PIP_WIDTH, height: pipHeight(video, PIP_WIDTH) });
  } catch {
    showToast('작은 창을 열지 못했습니다');
    return;
  } finally {
    pip.opening = false;
  }
  pip.win = win;
  pip.video = video;
  const style = win.document.createElement('style');
  style.textContent = pipStyles();
  win.document.head.append(style);
  syncPipRoot();
  win.document.body.append(els.player);
  els.pipNote.hidden = false;
  win.addEventListener('pagehide', closedPip, { once: true });
  renderFreq();
}

function closedPip() {
  pip.win = null;
  els.pipNote.before(els.player);
  els.pipNote.hidden = true;
  renderFreq();
  if (document.hidden) onVisibilityChange(); // 큰 창이 숨어 있으면 갱신을 멈춘다.
}

// 작은 창에서 영상 ↔ 소리가 바뀌면 창 높이를 맞춘다. 사용자 동작 없이 불리면 브라우저가 막을 수 있는데,
// 그때는 창 크기를 그대로 두고 영상이 남는 높이를 쓴다.
function fitPip(video) {
  if (!pip.win || pip.video === video) return;
  pip.video = video;
  try {
    pip.win.resizeBy(0, pipHeight(video, pip.win.innerWidth) - pip.win.innerHeight);
  } catch {
    // 위와 같다.
  }
}

// ---------------------------------------------------------------------------
// 이벤트 연결
// ---------------------------------------------------------------------------

function bindEvents() {
  bindModeMenu();
  bindMoreMenu();
  bindInstall();
  bindAbout();

  document.addEventListener('visibilitychange', onVisibilityChange);

  els.channelList.addEventListener('click', async (event) => {
    const card = event.target.closest('.channel');
    if (!card) return;
    if (opensElsewhere(event)) return;
    const station = state.stations.find((s) => s.id === card.dataset.id);
    if (!station) return; // 목록을 받기 전이면 링크대로 채널 페이지로 간다
    event.preventDefault();
    if (station.id === state.station?.id && !state.bora && isActive()) return; // 이미 듣는 중
    if (!station.video) {
      tune(station);
      return;
    }
    // 영상 채널은 지금 영상이 나오는지 먼저 확인한다. 안 나오는 시간이면 듣던 방송을 그대로 두고 알려만 준다.
    const seq = state.seq;
    let url;
    try {
      url = await fetchStreamUrl(station, false);
    } catch (err) {
      if (seq !== state.seq) return;
      if (err.offAir) {
        showToast(err.message, 4000);
        return;
      }
    }
    if (seq === state.seq) tune(station, false, { url }); // 다른 오류는 tune이 다시 받아 보고 알린다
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

  // 보이는 라디오 영상의 자체 컨트롤로 소리를 바꾸면 재생 영역의 볼륨 칸도 맞춘다.
  els.video.addEventListener('volumechange', () => {
    const { muted } = els.video;
    const volume = volumePosition(els.video.volume);
    if (muted === state.muted && Math.abs(els.video.volume - mediaGain()) < 1e-6) return; // applyVolume이 바꾼 것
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

  els.boraBtn.addEventListener('click', async () => {
    const { station } = state;
    if (!station?.hasBora) return;
    if (state.bora) {
      tune(station, false);
      return;
    }
    // 영상이 나오는지 먼저 확인한다. 나오지 않는 시간이면 듣던 라디오를 끊지 않고 알려만 준다.
    const seq = state.seq;
    boraChecking = true;
    renderBoraButton();
    try {
      const url = await fetchStreamUrl(station, true);
      if (seq === state.seq) tune(station, true, { url });
    } catch (err) {
      if (seq !== state.seq) return;
      showToast(err.offAir ? err.message : '보이는 라디오 주소를 가져오지 못했습니다', 4000);
      if (err.offAir && state.nowPlaying?.stationId === station.id) {
        state.nowPlaying.bora = false;
        renderBoraButton();
      }
    } finally {
      boraChecking = false;
      renderBoraButton();
    }
  });

  els.nowFreq.addEventListener('click', () => showToast(freqDetail(currentFreq()), 4000));
  els.sleepChip.addEventListener('click', () => showToast(els.sleepChip.title));
  els.songBtn.addEventListener('click', checkSong);
  els.pipBtn.addEventListener('click', openPip);
  els.pipBackBtn.addEventListener('click', () => pip.win?.close());
  if (CAN_PIP) new MutationObserver(syncPipRoot).observe(document.documentElement, { attributes: true });
  els.nowProgram.addEventListener('click', (event) => {
    if (event.target.closest('.song-now, .program-now')) flipSongLine();
  });
  new ResizeObserver(renderFreq).observe(els.nowMeta);
  const tickers = new ResizeObserver(fitTickers);
  tickers.observe(els.nowTitle);
  tickers.observe(els.nowProgram);
  // 마우스를 올리거나(터치는 닿는 순간) 누르면 그 줄만 다시 흘린다
  for (const line of [els.nowTitle, els.nowProgram]) {
    for (const type of ['pointerenter', 'pointerdown', 'focusin']) line.addEventListener(type, replayTicker);
  }

  for (const media of [els.audio, els.video]) {
    media.addEventListener('playing', () => onPlaying(media));
    media.addEventListener('timeupdate', () => onProgress(media));
    media.addEventListener('pause', () => onMediaPause(media));
    media.addEventListener('waiting', () => {
      if (media === state.media && state.phase === 'playing') {
        els.nowStatus.textContent = '버퍼링 중…';
        renderFreq();
      }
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
  applySkin();
  els.httpNote.hidden = !HTTPS_PAGE;

  bindEvents();
  setupMediaSession();
  setInterval(() => checkFrozen(), FROZEN_CHECK_MS);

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
    delete PAGE.listWait;
    return;
  }

  // 권역: 저장된 권역이 이 페이지에서 쓰는 권역이면 그것, 아니면 처음 목록의 권역. 열 때는 저장하지 않는다.
  const known = (id) => state.regions.some((r) => r.id === id);
  const fits = (id) => known(id) && (!PAGE.pageRegions || PAGE.pageRegions === '*' || PAGE.pageRegions.split(' ').includes(id));
  const savedRegion = load(STORAGE_KEYS.region);
  state.region = fits(savedRegion) ? savedRegion : known(PAGE.pageRegion) ? PAGE.pageRegion : state.regions[0].id;
  state.station = state.stations.find((s) => s.id === PAGE.pageChannel) ?? null; // 채널 페이지: 골라만 두고 재생하지 않는다
  renderTabs();
  renderChannels();
}

init();
