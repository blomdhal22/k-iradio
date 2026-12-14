# 04. 아키텍처 설계서

> 문서 번호 DOC-04 · 버전 1.0 · 작성일 2026-12-09

## 1. 시스템 구성

등장하는 쪽은 셋이다: **브라우저**, **서버**, **방송사 서버**.
서버는 "어디서 들으면 되는지(주소)"만 알려 주고, **소리 데이터는 방송사에서 브라우저로 바로 간다**(ADR-02).

서버는 두 가지로 실행할 수 있고, API 처리 코드(`src/api.js`)는 둘이 같다(ADR-10).
- **이 PC의 Node 서버**: `npm start` → http://localhost:3000 (아래 그림)
- **Cloudflare Worker**: GitHub에 push하면 자동 배포 → `https://k-iradio.dhal.kr` (workers.dev 주소도 열림, §1.1, ADR-09, ADR-18)

```mermaid
flowchart LR
  subgraph B["브라우저"]
    APP["app.js<br/>화면·재생 제어"]
    HLS["hls.js<br/>HLS 조각 재생"]
    MEDIA["audio / video 요소"]
  end
  subgraph S["Node 서버 (127.0.0.1:3000)"]
    SRV["server.js<br/>라우팅·정적 파일"]
    DATA["stations.js<br/>채널 데이터"]
    RES["resolvers.js<br/>주소 해석기"]
    CACHE["cache.js<br/>주소 캐시(최대 12시간)"]
  end
  subgraph X["방송사"]
    API["주소 발급 API<br/>KBS·MBC·SBS·EBS·AFN"]
    CDN["스트림 서버<br/>HLS·MP3·AAC"]
  end
  APP -- "목록·주소 요청" --> SRV
  SRV --> DATA
  SRV --> CACHE
  SRV --> RES
  RES -- "토큰 주소 요청" --> API
  APP --> HLS --> MEDIA
  HLS -- "플레이리스트·조각" --> CDN
  MEDIA -- "MP3·AAC 직접" --> CDN
```

### 1.1 Cloudflare 배포 구성 (2026-12-10 추가)

```mermaid
flowchart LR
  GH["GitHub<br/>blomdhal22/k-iradio"] -- "push → Workers Builds<br/>(npm install, wrangler deploy)" --> CF
  subgraph B["브라우저"]
    APP["app.js · hls.js"]
  end
  subgraph CF["Cloudflare (Workers 무료 요금제)"]
    ASSETS["정적 파일 public/<br/>Worker를 거치지 않음, 무료·무제한"]
    W["Worker src/worker.js<br/>→ src/api.js"]
    MEM["isolate 메모리 캐시"]
    KV["KV STREAM_CACHE<br/>주소 캐시(최대 12시간)"]
    RL["Rate Limiting FRESH_LIMITER<br/>fresh=1 IP당 1분 10번"]
  end
  subgraph X["방송사"]
    API["주소 발급·편성 API"]
    CDN["스트림 서버"]
  end
  APP -- "/, /app.js, /vendor/hls.min.js …" --> ASSETS
  APP -- "/api/*" --> W
  W --> MEM
  MEM -- "없으면" --> KV
  W --> RL
  W -- "토큰 주소·편성 요청" --> API
  APP -- "스트림(https 주소만)" --> CDN
```

| 항목 | Node 서버 | Cloudflare Worker |
|---|---|---|
| 주소 | http://localhost:3000 (HTTP) | `https://k-iradio.dhal.kr` (HTTPS). `k-iradio.{서브도메인}.workers.dev`도 열림 |
| 정적 파일 | `server.js`가 `public/`에서 읽어 줌. hls.js는 `node_modules`에서 | Cloudflare가 `public/`을 바로 줌. hls.js는 빌드 때 `public/vendor/`로 복사 |
| API | `server.js` → `src/api.js` | `src/worker.js` → `src/api.js` |
| 주소 캐시 | 프로세스 메모리 | isolate 메모리 → KV (06 §7) |
| `fresh=1` 제한 | 채널마다 1분에 한 번만 새로 받음 | 같은 규칙 + IP마다 1분에 10번(Rate Limiting) |
| http:// 전용 채널 28개 | 재생됨 | 새 탭에서 방송사 주소를 연다(ADR-11) |
| 로그 | 터미널 | 대시보드 Workers Logs |
| 한도 | 없음 | 요청 하루 10만(정적 파일 제외), 요청당 CPU 10ms, KV 쓰기 하루 1,000 |

## 2. 디렉터리 구조

```
k-iradio/
├── package.json              # 스크립트(start, dev, check, check:api, build, cf:dev, cf:check), 의존성 hls.js, 개발 의존성 wrangler
├── wrangler.jsonc            # Cloudflare Worker 설정: 정적 파일, 빌드 명령, KV·Rate Limiting 바인딩, 로그, 기능 스위치(vars)
├── server.js                 # Node 서버: 정적 파일 제공, /api/*는 src/api.js에 넘김
├── README.md                 # 소개, 실행·배포 방법, 출처
├── LICENSE
├── .github/workflows/
│   ├── stream-check.yml      # 매일 정기 점검 → 이슈 "스트림 점검 현황"(ADR-17)
│   └── claude.yml            # 이슈·PR 댓글의 @claude 요청 처리(저장소 주인만)
├── src/
│   ├── api.js                # /api/* 처리(Node·Worker 공통): 목록, 주소(캐시·fresh 규칙), 새 탭 넘겨주기, 프로그램 정보, 기능 스위치
│   ├── worker.js             # Cloudflare Worker 입구: 메모리+KV 저장소, Rate Limiting
│   ├── regions.js            # 9개 권역 정의
│   ├── stations.js           # 채널 데이터 173개
│   ├── resolvers.js          # 토큰·날짜코드 주소 해석기
│   ├── nowplaying.js         # 지금 프로그램·곡 정보
│   ├── schedule.js           # 지역 방송사 편성표 해석
│   └── cache.js              # 만료 시간이 있는 메모리 캐시, 메모리 저장소
├── public/
│   ├── index.html            # 화면 골격, 첫 화면 테마 스크립트
│   ├── style.css             # 스타일(라이트·다크, 반응형)
│   ├── app.js                # 화면 렌더링, 재생 제어, 테마 전환, 볼륨
│   ├── favicon.svg
│   └── vendor/               # npm run build가 만듦(hls.js 복사본·라이선스). git에 넣지 않음
├── scripts/
│   ├── check-streams.js      # 전체 채널 스트림 점검(--retry, --json)
│   ├── check-report.js       # 점검 결과를 지난번과 비교해 이슈로 알림(정기 점검 봇)
│   ├── check-api.js          # 실행 중인 서버(로컬·배포)에 전체 채널 주소를 물어 점검
│   └── build-assets.js       # hls.js를 public/vendor/로 복사(npm run build, npm install 때 자동)
└── doc/                      # 이 문서들, templates/(보고 양식)
```

## 3. 요청 흐름

### 3.1 페이지 열기

1. 브라우저가 `GET /`를 요청하면 서버가 `public/index.html`을 돌려준다.
2. HTML이 `style.css`, `/vendor/hls.min.js`, `app.js`를 불러온다.
3. `app.js`가 `GET /api/stations`로 권역과 채널 목록을 받아 탭과 채널 버튼을 만든다.

### 3.2 채널 재생

```mermaid
sequenceDiagram
  actor U as 사용자
  participant B as 브라우저(app.js)
  participant S as Node 서버
  participant API as 방송사 API
  participant CDN as 방송사 스트림 서버
  U->>B: 채널 클릭
  B->>S: GET /api/stream/kbs-1fm
  alt 고정 주소 채널
    S-->>B: { url } (stations.js 값 그대로)
  else 토큰 채널, 캐시에 있음
    S-->>B: { url }
  else 토큰 채널, 캐시에 없음
    S->>API: 주소 요청 (5초 타임아웃)
    API-->>S: 토큰이 붙은 URL
    S-->>B: { url } (캐시에 저장, 최대 12시간)
  end
  B->>CDN: m3u8 플레이리스트 요청
  loop 재생하는 동안 몇 초마다
    B->>CDN: 플레이리스트 갱신, 새 조각 받기
  end
```

Cloudflare Worker도 흐름이 같다. 캐시를 isolate 메모리에서 먼저 찾고, 없으면 KV에서 찾는다는 점만 다르다(06 §7).

### 3.3 재생 실패와 재시도

1. 재생 중 복구할 수 없는 오류가 나면(hls.js 치명적 오류, `<audio>` 오류·종료) `GET /api/stream/:id?fresh=1`로 **캐시를 건너뛰고 새 주소를 받아 한 번만** 다시 시도한다. 토큰 만료에 대비한 동작이다.
   - 서버는 그 채널 주소를 받은 지 1분이 안 됐으면 새로 받지 않고 방금 받은 주소를 준다. Worker는 IP마다 1분에 10번까지만 받아 준다(ADR-12).
2. 다시 실패하면 "이 채널은 지금 재생할 수 없습니다"를 표시한다.

## 4. 기술 스택

| 영역 | 선택 | 이유 |
|---|---|---|
| 서버(로컬) | Node.js 20 이상, 내장 `http` 모듈 | 라우트가 3개뿐이라 프레임워크가 필요 없음(ADR-01) |
| 서버(배포) | Cloudflare Workers(정적 파일 + Worker), KV, Rate Limiting | 도메인·서버 없이 무료 HTTPS, GitHub push로 자동 배포(ADR-09) |
| 배포 도구 | wrangler 4(개발 의존성) | 로컬에서 Worker 실행(`npm run cf:dev`)과 배포 설정 검증 |
| 외부 호출 | 내장 `fetch` + `AbortSignal.timeout` | 추가 의존성 없이 타임아웃 처리 |
| 모듈 | ES Modules(`"type": "module"`) | 서버와 브라우저가 같은 문법 사용 |
| 화면 | HTML + CSS + 바닐라 JS, 빌드 없음 | 화면이 하나뿐이고 단순함 |
| HLS 재생 | hls.js 1.7.x(npm, 로컬 제공) | Chrome·Firefox는 HLS를 기본 지원하지 않음(ADR-08) |
| 점검 도구 | Node 스크립트 | 서버와 같은 데이터·해석기를 재사용 |

## 5. 모듈별 책임

| 모듈 | 책임 | 하지 않는 일 |
|---|---|---|
| `server.js` | Node 서버. 정적 파일 제공, `/api/*`를 `src/api.js`에 넘기고 그 응답을 Node 응답으로 옮김 | 소리 데이터 중계 |
| `src/api.js` | `/api/*` 라우팅, 채널 목록, 주소 캐시 규칙(fresh 1분, 영상 30초), 오류를 상태 코드로 변환. 웹 표준 `Request`→`Response` | 저장소 구현(인자로 받음) |
| `src/worker.js` | Cloudflare Worker 입구. 메모리+KV 저장소, Rate Limiting 연결 | 정적 파일(Cloudflare가 직접 줌) |
| `src/nowplaying.js` | 방송사별 지금 프로그램·곡 정보, 응답 단기 캐시 | |
| `src/schedule.js` | 지역 MBC·지역민방 홈페이지 편성표를 읽어 지금 프로그램을 찾음(ADR-23) | |
| `scripts/build-assets.js` | hls.js와 라이선스를 `public/vendor/`로 복사 | |
| `src/stations.js` | 채널 데이터와 id 조회(`findStation`), id 중복 검사 | 네트워크 호출 |
| `src/resolvers.js` | `source` 설정을 실제 URL로 변환(`resolveSource`), 결과가 URL인지 검증. MBC 주소 API는 HTTPS 연결이 실패하면 HTTP로 다시 부르고 MBC 도메인 주소인지 확인(ADR-13) | 캐시 |
| `src/cache.js` | 키별 값과 만료 시각 관리(`TtlCache`), Node용 주소 저장소(`memoryStore`) | |
| `public/app.js` | 목록 렌더링, 재생 상태 관리, hls.js 제어, 부가 기능 | 주소 발급 |
| `scripts/check-streams.js` | 모든 채널의 주소 해석 → 플레이리스트 → 첫 조각까지 확인 | |

## 6. 오류 처리 전략

| 위치 | 상황 | 처리 |
|---|---|---|
| 서버 | 없는 채널 id | 404 `{ error }` |
| 서버 | 보이는 라디오 미지원 채널에 `bora=1` | 400 `{ error }` |
| 서버 | 해석기 실패(방송사 API 오류·타임아웃·형식 이상) | 502 `{ error }`, 콘솔에 `[stream] id: 원인` 기록 |
| 서버 | 그중 KBS 해석기 채널 | 502에 `direct: { kbs, index }`를 붙인다(ADR-14) |
| 서버 | `fresh=1`인데 주소를 받은 지 1분 미만, 또는 IP 한도 초과(Worker) | 오류 없이 보관된 주소를 줌. 한도 초과는 `[fresh]` 경고 로그 |
| Worker | KV 읽기·쓰기 실패(하루 쓰기 한도 초과 등) | `[kv]` 로그만 남기고 메모리 캐시로 계속 동작 |
| Worker | Rate Limiting 오류·바인딩 없음 | 제한 없이 허용 |
| 화면 | HTTPS 페이지에서 `httpOnly` 채널을 누름 | 새 탭에서 `/api/listen/{id}`를 연다. 이 페이지는 "새 탭에서 열었습니다"(ADR-11) |
| 화면 | HTTPS 페이지에서 그 밖의 http:// 주소를 받음 | 재생하지 않고 "이 채널은 [새 탭에서 재생]으로 들어 주세요" |
| 화면 | 주소 요청이 502 + `direct` | KBS API를 직접 불러 주소를 받는다. 그 채널은 페이지를 닫을 때까지 바로 KBS에 묻는다(ADR-14). 이것도 실패하면 아래 줄 |
| 화면 | 주소 요청 실패 | "스트림 주소를 가져오지 못했습니다" |
| 화면 | hls.js 미디어 오류 | `recoverMediaError()`로 한 번 복구 시도 |
| 화면 | 그 밖의 치명적 재생 오류 | 새 주소로 1회 재시도 → 실패하면 오류 표시 |
| 화면 | 자동재생 차단(`NotAllowedError`) | "재생 버튼을 눌러 주세요" |
| 화면 | 채널 전환 중 늦게 온 응답 | 요청 번호(`seq`)가 다르면 버림 |

## 7. 보안

- 기본 바인딩 주소는 `127.0.0.1`이다. 다른 기기에서 접속하려면 `HOST=0.0.0.0`을 명시해야 한다.
- 정적 파일 경로는 디코딩 후 `public/` 기준으로 절대 경로를 만들고, `public/` 밖이면 403을 돌려준다.
- `GET`, `HEAD` 외 메서드는 405로 거부한다.
- 채널 id는 `[\w-]+` 형식만 받는다.
- 화면은 채널 이름을 `textContent`로만 넣는다(`innerHTML` 미사용).
- 목록 API에는 스트림 주소를 넣지 않는다. 토큰 주소는 재생할 때만 발급한다.
- **Cloudflare 배포는 인증 없이 공개된다.** `workers.dev` 주소를 아는 사람은 누구나 쓸 수 있다. 스트림은 중계하지 않고 방송사 주소만 알려 주며, 방송사와 관계없는 비공식·비영리 개인 청취용임을 바닥글에 적는다. 접근을 막으려면 Cloudflare Access를 붙인다(범위 밖).
- 무료 한도를 소모시키는 반복 요청에 대비해 `fresh=1`을 제한한다(ADR-12). 요청 수 자체(하루 10만)는 Cloudflare가 막으며, 넘으면 다음 날 09:00(KST)까지 API가 1027 오류를 낸다.
- MBC 주소 API를 HTTP로 다시 부를 때는 응답이 중간에서 바뀔 수 있으므로 `https://*.imbc.com/` 주소만 받는다(ADR-13).

## 8. 설정

| 환경 변수 | 기본값 | 설명 |
|---|---|---|
| `PORT` | `3000` | 서버 포트 |
| `HOST` | `127.0.0.1` | 바인딩 주소 |
| `FEATURE_NOW_PLAYING` | `on` | 지금 프로그램 이름. `off`(또는 `false`, `0`)이면 끈다(ADR-15). Worker는 `wrangler.jsonc`의 `vars`에서 읽고, 배포 값은 `on`(2026-12-14부터, ADR-21) |
| `FEATURE_SONG_INFO` | `on` | 방금 나온 곡(MBC 본사). `FEATURE_NOW_PLAYING`이 꺼져 있으면 함께 꺼진다. 배포 값은 `off`(ADR-21) |

코드 안의 상수:

| 위치 | 상수 | 값 |
|---|---|---|
| `src/resolvers.js` | `MAX_CACHE_MS` (주소 캐시 최대 유효 시간) | 12시간. 주소별 규칙은 06 §7 |
| `src/resolvers.js` | `TIMEOUT_MS` | 5000ms |
| `scripts/check-streams.js` | `TIMEOUT_MS`, `CONCURRENCY` | 8000ms, 동시 8건 |
| `src/api.js` | `FRESH_MIN_INTERVAL_MS` | 60초. 이보다 최근에 받은 주소는 `fresh=1`이어도 그대로 줌 |
| `src/api.js` | `VIDEO_CACHE_MS` | 30초. 영상 주소와 "영상 없음" 결과 재사용 |
| `src/worker.js` | `KV_MIN_TTL_MS` | 60초. KV가 받는 최소 만료 시간. 이보다 짧으면 메모리에만 둠 |
| `public/app.js` | `PROGRAM_END_MARGIN_MS`, `PROGRAM_STALE_RETRY_MS`, `PROGRAM_UNKNOWN_RETRY_MS`, `SONG_INTERVAL_MS` | 5초, 1분, 10분, 30초. 방송 정보를 다시 묻는 시점(ADR-21) |

Cloudflare 설정(`wrangler.jsonc`):

| 항목 | 값 | 설명 |
|---|---|---|
| `name` | `k-iradio` | Worker 이름. 주소가 `k-iradio.{서브도메인}.workers.dev`가 됨 |
| `main` | `src/worker.js` | |
| `assets.directory` | `./public` | 정적 파일. 파일이 없는 경로만 Worker로 감 |
| `build.command` | `npm run build` | `wrangler dev`·`deploy` 전에 실행 |
| `kv_namespaces` | `STREAM_CACHE` (id 없음) | 첫 배포 때 Cloudflare가 만들어 연결(자동 프로비저닝) |
| `ratelimits` | `FRESH_LIMITER`, 60초에 10번 | `fresh=1` IP별 제한 |
| `observability.enabled` | `true` | Workers Logs |
| `vars.FEATURE_NOW_PLAYING` | `on` | 배포에서도 프로그램 이름을 보인다(ADR-21. 2026-12-10~14에는 `off`, ADR-15) |
| `vars.FEATURE_SONG_INFO` | `off` | 배포에서 곡 정보를 끈다(ADR-21) |
| `workers_dev`, `preview_urls` | `true` | workers.dev 주소와 미리보기 주소. 배포할 때마다 이 값으로 맞춰진다 |
| `routes` | `k-iradio.dhal.kr`, `custom_domain: true` | 자체 도메인. 배포할 때 DNS 레코드와 인증서가 자동으로 생긴다(ADR-18) |

## 9. 결정 기록 (ADR)

### ADR-01 서버는 Node 내장 `http`로 만든다
- **상황**: 필요한 라우트는 정적 파일, 목록 API, 주소 API 세 가지뿐이다.
- **결정**: Express 같은 프레임워크 없이 내장 `http`로 만든다.
- **대안**: Express(익숙하지만 의존성 증가), Python FastAPI(서버·화면 언어가 달라짐).
- **결과**: 의존성은 hls.js 하나. 라우팅·MIME·경로 검사를 직접 작성해야 한다.

### ADR-02 스트림 중계(프록시)를 두지 않는다
- **상황**: 03 문서 §4.2에서 주요 스트림 서버가 CORS를 허용함을 확인했다.
- **결정**: 서버는 주소만 발급하고, 브라우저가 방송사에서 직접 받는다.
- **대안**: 모든 스트림을 서버가 중계(CORS 문제는 사라지지만 서버 부하와 구현량 증가).
- **결과**: 구조가 단순하다. CORS를 허용하지 않는 채널(예: 안동MBC)은 재생할 수 없다(R-03).

### ADR-03 원본 코드를 쓰지 않는다
- **상황**: 원본 저장소에 라이선스가 없다.
- **결정**: 코드는 새로 작성하고, 스트림 주소 같은 사실 정보만 참고한다.
- **결과**: 데이터 구조와 화면을 자유롭게 다시 설계할 수 있다(ADR-04).

### ADR-04 채널은 고유 id 하나로 찾는다
- **상황**: 원본은 `stn`·`ch`·`city` 조합으로 찾는데, 같은 키에 다른 브랜드가 묶이는 등 규칙이 복잡하다.
- **결정**: `kbs-1fm-busan` 같은 고유 id를 가진 평평한 배열로 만든다.
- **결과**: 조회가 단순하고 URL에 그대로 쓸 수 있다. 원본 사이트와 API 호환은 되지 않는다.

### ADR-05 토큰 주소는 메모리에 캐시한다 (2026-12-10 개정: 30분 → 최대 12시간)
- **상황**: 원본은 Workers KV에 12시간 캐시한다. 처음에는 혼자 쓰는 로컬 서버라 API 호출 부담이 작다고 보고 30분으로 정했다. 공개 서비스(Cloudflare 무료 요금제)를 검토하면서 KV 쓰기 한도(하루 1,000건)가 문제가 됐다. 30분이면 해석기 채널 59개가 하루 최대 약 2,700번 저장한다.
- **결정**: 주소에 적힌 만료 시각의 절반까지, 최대 12시간 보관한다. 만료 시각을 읽을 수 없는 토큰은 30분, 날짜로 계산하는 부산MBC는 보관하지 않는다(06 §7). 재생 실패 시 `fresh=1`로 우회하는 것은 그대로다.
- **결과**: 하루 최대 저장 횟수가 약 260번으로 줄었다. 나눠 주는 주소에는 늘 원래 유효기간의 절반 이상이 남는다. 서버를 다시 시작하면 캐시가 비워진다.
- **2026-12-10 추가**: Cloudflare Worker에서는 같은 규칙으로 isolate 메모리와 KV에 둔다(ADR-09, 06 §7). 로컬 Worker에서 전체 채널을 한 번씩 받았을 때 KV 키는 56개였다.

### ADR-06 기본은 이 PC에서만 접속하게 한다
- **결정**: `HOST` 기본값을 `127.0.0.1`로 한다.
- **결과**: 같은 네트워크의 다른 기기에서 쓰려면 `HOST=0.0.0.0`을 명시해야 한다.

### ADR-07 공동체FM은 범위에서 뺀다
- **상황**: 원본의 공동체FM 27개는 소규모라 주소 변경이 잦다.
- **결정**: 착수 시 과제 책임자가 "주요 방송사 + 전국 권역"으로 범위를 정했다.
- **결과**: 채널 171개. 나중에 추가하려면 `stations.js`에 데이터만 넣으면 된다.

### ADR-08 hls.js는 npm으로 설치해 로컬에서 제공한다
- **결정**: CDN 대신 `node_modules/hls.js/dist/hls.min.js`를 `/vendor/hls.min.js`로 제공한다.
- **결과**: 버전이 `package-lock.json`에 고정되고, CDN 장애의 영향을 받지 않는다.
- **2026-12-10 추가**: Cloudflare는 `public/` 안의 파일만 정적 파일로 내보내므로, `npm run build`(`scripts/build-assets.js`)가 `hls.min.js`, 소스맵, 라이선스(Apache-2.0)를 `public/vendor/`로 복사한다. `npm install` 때(`postinstall`)와 `wrangler dev`·`deploy` 전(`build.command`)에 자동으로 실행된다.

### ADR-09 공개 배포는 Cloudflare Workers(정적 파일 + Worker)로 한다 (2026-12-10)
- **상황**: 도메인과 서버 없이 HTTPS 주소로 쓰고 싶다. GitHub에 push하면 자동으로 배포되기를 원한다. 원본 사이트도 Cloudflare(Workers + KV)를 쓴다.
- **결정**: Cloudflare Workers 무료 요금제에 정적 파일(`assets`)과 Worker를 함께 배포한다. GitHub 저장소를 Workers Builds에 연결해 `main`에 push하면 배포하고, 다른 브랜치는 미리보기 주소를 만든다.
- **대안**: Cloudflare Pages(계속 지원되지만 Cloudflare가 새 프로젝트에는 Workers를 권장), Vercel·Netlify(함수 실행 시간·한도가 비슷하나 원본과 구조가 달라짐), 집 PC 공개(포트 개방·상시 가동 부담).
- **결과**: 정적 파일 요청은 무료·무제한이고, `/api/*`만 하루 10만 요청 한도에 들어간다. 로컬 Node 실행 방법은 그대로 둔다. 무료 한도(요청당 CPU 10ms, KV 쓰기 하루 1,000)를 지키도록 설계해야 한다(ADR-12, R-15).

### ADR-10 API 코드는 Node와 Worker가 함께 쓴다 (2026-12-10)
- **상황**: Node 서버와 Worker가 같은 API를 따로 구현하면 동작이 어긋나기 쉽다.
- **결정**: `/api/*` 처리를 웹 표준 `Request`를 받아 `Response`를 돌려주는 `src/api.js`로 모은다. 환경마다 다른 것(주소 저장소, `fresh=1` 허용 여부)은 인자로 받는다. Node 서버는 `Response`를 Node 응답으로 옮기기만 한다.
- **결과**: 해석기·캐시 규칙·오류 처리가 한 곳에 있다. Node 22와 Workers 런타임(workerd) 모두 `Request`·`Response`·`fetch`·`AbortSignal.timeout`을 지원해 코드 변경 없이 돈다. Workers에서는 요청 사이에 Promise를 공유하면 안 되므로 같은 주소를 동시에 받는 요청을 하나로 합치지 않는다.

### ADR-11 http:// 전용 채널은 HTTPS 페이지에서 새 탭으로 연다 (2026-12-10, 같은 날 개정)
- **상황**: HTTPS 페이지는 http:// 스트림 요청을 브라우저가 막는다(혼합 콘텐츠). 171개 중 28개(지역 MBC 3곳, 지역민방 4곳, FEBC 10곳, BBS 4곳, CPBC 4곳 등)가 http만 제공하고, https로 바꿔 접속해도 되지 않는다(2026-12-10 확인).
- **결정**: 서버가 목록에 `httpOnly`를 넣는다. 화면은 HTTPS로 열렸을 때 그 채널에 "새 탭" 배지를 달고, 누르면 새 탭에서 `/api/listen/{id}`를 연다. 서버는 방송사 주소로 302를 준다. 새 탭은 최상위 페이지라 혼합 콘텐츠로 막히지 않고, 브라우저 내장 플레이어가 재생한다. 주소를 기다렸다 열면 팝업 차단에 걸릴 수 있어서, 클릭한 순간 서버의 넘겨주기 주소를 연다. 로컬(http://)에서는 그대로 재생한다. (처음 결정은 "재생하지 않고 URL 복사 안내"였다.)
- **대안**: Worker가 스트림을 중계(조각마다 요청이 생겨 하루 10만 요청 한도를 금방 넘고, 방송 중계에 해당할 수 있음), 목록에서 숨김(있는 줄 모르게 됨).
- **결과**: 배포 주소에서 143개는 이 페이지에서, http 전용은 새 탭에서 재생한다. 새 탭 재생은 브라우저 내장 HLS 지원에 달려 있다. FEBC는 Windows Chrome에서 재생되고 Ubuntu Chrome에서는 재생되지 않는다(사용자 확인, 2026-12-10). 시험용 Linux 헤드리스 Chrome 159도 15/28만 재생했다(FEBC 10개·원주MBC FM4U는 `readyState` 0에서 멈춤, 같은 형식의 CPBC는 재생되어 원인 미확인). 그래서 이 페이지의 상태 줄은 "재생 중"이 아니라 "새 탭에서 열었습니다"로 쓴다. Firefox는 HLS를 내장 재생하지 않는다. 안 되는 채널은 URL 복사 후 VLC 등으로 듣는다.

### ADR-12 `fresh=1`은 채널마다 1분에 한 번, IP마다 1분에 10번으로 제한한다 (2026-12-10)
- **상황**: `fresh=1`은 캐시를 건너뛰므로, 되풀이하면 방송사 API를 계속 부르고 KV 쓰기 한도(하루 1,000)를 써 버린다.
- **결정**: (1) 그 채널 주소를 받은 지 1분이 안 됐으면 `fresh=1`이어도 받은 주소를 준다(Node·Worker 공통). (2) Worker는 Rate Limiting 바인딩으로 IP마다 1분에 10번까지만 `fresh=1`을 받아 준다. 넘으면 오류 대신 보관된 주소를 준다. (3) 영상 확인 결과는 30초 재사용한다. (4) KV가 실패해도 메모리 캐시로 계속 동작한다.
- **결과**: 재생 실패 후 1회 재시도라는 원래 용도에는 지장이 없다. 여러 IP에서 계속 요청하면 KV 쓰기 한도는 소모될 수 있지만, 그래도 서비스는 메모리 캐시로 돈다.

### ADR-13 MBC 주소 API는 HTTPS가 실패하면 HTTP로 다시 부른다 (2026-12-10)
- **상황**: `sminiplay.imbc.com`·`nminiplay.imbc.com`은 TLS 1.2의 옛 암호 방식(CBC, RSA 키 교환)만 받는다. 로컬 Worker 런타임(workerd)은 그 방식을 제안하지 않아 연결이 끊겼다(`TLS handshake failed`). 같은 API가 HTTP로도 응답한다.
- **결정**: HTTPS로 먼저 부르고, 연결 자체가 실패하면(시간 초과·HTTP 오류 상태 제외) HTTP로 다시 부른다. HTTP 응답은 바뀔 수 있으므로 받은 주소가 `https://*.imbc.com/`일 때만 쓴다.
- **결과**: 로컬 Worker에서 MBC 3개 채널과 보이는 라디오가 동작한다. 배포된 Worker의 외부 연결은 Cloudflare 망을 거치므로 결과가 다를 수 있어 배포 후 확인한다(TC-CF-08). 첫 배포에서 MBC 3개 채널과 FM4U 보이는 라디오 모두 성공(2026-12-10).

### ADR-14 KBS 주소를 서버가 받지 못하면 브라우저가 KBS에 직접 묻는다 (2026-12-10)
- **상황**: 첫 배포 후 KBS 지역국 40개 채널이 모두 502였다. 같은 API로 본사 6개 채널은 성공했다. 한국에서 접속했지만 Worker는 미국 LAX(로스앤젤레스) 데이터센터에서 돌았다(무료 요금제 경로, 11 R-17). 같은 코드가 한국에 있는 이 PC의 Node 서버와 로컬 Worker에서는 모두 성공하므로, KBS가 해외에서 온 요청에는 지역국 주소를 주지 않는 것으로 본다(11 ISS-14).
- **결정**: KBS 해석기가 실패하면 502 응답에 채널 코드(`direct: { kbs, index }`)를 넣는다. 화면은 그 코드로 KBS API를 직접 불러 주소를 받는다. KBS API는 브라우저 직접 호출을 허용한다(`Access-Control-Allow-Origin: *`, 03 §4.1, 배포 주소 Origin으로도 2026-12-10 확인). 이렇게 된 채널은 페이지를 닫을 때까지 서버를 거치지 않고 바로 KBS에 묻는다.
- **대안**: (1) Worker 실행 위치를 한국 근처로 지정(`placement`). 설정만 바꾸면 되지만 무료 요금제에서 되는지, 한국 데이터센터에서 나가는 요청을 KBS가 한국으로 보는지 확인되지 않았다(11 I-14). (2) KBS 채널은 처음부터 브라우저가 조회. 로컬 Node 서버의 동작까지 바뀌고 서버 캐시를 쓰지 못한다.
- **결과**: 서버가 성공하는 곳(로컬 실행, KBS 본사 채널)은 동작이 그대로다. 배포 주소에서 KBS 지역 채널은 처음 한 번 서버 왕복(약 1초)이 더 든다. 해외에서 접속하면 KBS 자체 서비스처럼 지역 채널을 들을 수 없다. KBS가 브라우저 직접 호출을 막으면 다시 실패한다.

### ADR-15 기능 스위치로 방송 정보를 배포에서 끈다 (2026-12-10)
- **상황**: 방송 정보(프로그램·곡)는 재생 중 30초마다 Worker 요청을 만든다. 한 사람이 1시간 들으면 120건이라, 하루 10만 건 무료 한도의 대부분이 이 요청이다(주소 요청은 채널을 고를 때 1건). 무료 요금제는 한도를 넘어도 요금이 나가지 않지만, 다음 날 09:00(KST)까지 API가 멈춘다(11 R-16).
- **결정**: C의 `#ifdef`처럼 실행 환경마다 기능을 켜고 끄는 스위치를 둔다. `FEATURE_NOW_PLAYING`(`on` 기본 | `off`)을 Node는 환경 변수에서, Worker는 `wrangler.jsonc`의 `vars`에서 읽는다(`src/api.js` `readFeatures`). 끄면 `/api/stations`가 모든 채널의 `hasNowPlaying`을 `false`로 주어 화면이 묻지 않고, `/api/nowplaying`은 방송사에 묻지 않고 404로 답한다. 목록에 `features`를 넣어 켜진 기능을 알린다. Cloudflare 배포는 `off`, 로컬 Node는 `on`이다.
- **대안**: (1) 빌드 때 상수로 바꿔 넣기(wrangler `define`). 코드가 아예 빠지는 진짜 `#ifdef`에 가깝지만 Worker 번들에만 적용되고 Node 서버와 정적 파일(화면)에는 적용되지 않는다. (2) 요청 간격 늘리기. 요청이 줄 뿐 0이 되지 않는다. (3) 화면 코드에서 끄기. 배포마다 화면 파일을 따로 만들어야 한다.
- **결과**: 배포에서는 Worker 요청이 페이지를 열 때 1건, 채널을 고를 때 1건 정도라 듣는 시간과 상관없이 하루 수만 번의 채널 선택까지 한도 안이다. 다시 켜려면 값만 바꿔 push한다. 엄밀히는 컴파일 때 코드를 빼는 `#ifdef`가 아니라 시작할 때 읽는 설정값이라, 같은 코드가 Node와 Worker에서 다르게 동작한다.
- **개정**(2026-12-14): 방송 정보를 프로그램 이름과 곡 정보로 나누고, 프로그램 이름은 프로그램이 끝날 때만 묻게 바꿔 배포에서 다시 켰다. 배포에서 꺼 두는 것은 곡 정보뿐이다(ADR-21).

### ADR-16 화면 테마는 `<html data-theme>`와 `<head>` 인라인 스크립트로 정한다 (2026-12-10)
- **상황**: 테마를 `app.js`(defer)에서 적용하면, 저장된 테마가 OS 설정과 다를 때 새로고침마다 첫 화면이 잠깐 다른 색으로 보인다(깜빡임).
- **결정**: 고른 적이 없으면 `data-theme`을 두지 않아 CSS의 `prefers-color-scheme`이 정한다. 라이트 모드·다크 모드를 고르면 `<html data-theme="light|dark">`로 고정한다. 전환 버튼의 글자·아이콘(누르면 바뀔 모드)도 같은 조건의 CSS로 고르므로 스크립트가 돌기 전부터 맞게 보인다. 저장값은 `<head>`의 짧은 인라인 스크립트가 스타일시트보다 먼저 적용한다. 다크 팔레트는 미디어 쿼리 안(`:root:not([data-theme='light'])`)과 `:root[data-theme='dark']` 두 곳에 같은 값으로 둔다.
- **대안**: (1) CSS `light-dark()` 함수. 색을 한 번만 적으면 되지만 2024년 이전 브라우저(iOS 17.4 이하 Safari 등)에서는 색이 모두 빠진다. (2) JS가 시스템 설정까지 풀어서 늘 `light`·`dark`를 넣기. OS 설정이 바뀌는 것을 JS가 따라가야 하고, JS가 없으면 다크 모드가 안 된다.
- **결과**: 고른 적이 없을 때 OS 설정이 바뀌면 새로고침 없이 따라간다. (처음에는 라이트·다크·시스템 세 가지 메뉴였으나 2026-12-10 사용자 요청으로 두 가지 전환 버튼으로 바꿨다. 예전 저장값 `system`은 고른 적 없음으로 본다.) 다크 색을 바꿀 때는 `style.css`의 두 곳을 함께 고친다. 저장 키 이름(`radio.theme`)은 `index.html`과 `app.js` 두 곳에 있다.

### ADR-17 정기 점검은 GitHub Actions가 돌리고, 달라진 것만 이슈로 알린다. AI는 요청할 때만 (2026-12-10)
- **상황**: 방송사 주소·API는 예고 없이 바뀐다(원본 저장소 기록에서도 확인됨). 점검 도구(`npm run check`)는 있지만 사람이 돌려야 했다.
- **결정**: `.github/workflows/stream-check.yml`이 매일 06:17(KST)에 전체 점검을 하고, `scripts/check-report.js`가 이슈 하나("스트림 점검 현황")에 지난번과 달라진 것(새로 실패·복구)만 댓글로 남긴다. 지난번 실패 목록은 이슈 본문 끝 HTML 주석에 JSON(base64)으로 둔다. 실패는 20초 뒤 한 번 더 점검해 일시적인 끊김을 거른다. 고치는 일은 저장소 주인이 이슈에 `@claude …`라고 쓸 때만 Claude GitHub Action(`claude.yml`)이 맡고, 병합은 사람이 한다.
- **대안**: (1) 내 PC에서 점검(한국이라 정확하지만 PC가 켜져 있어야 함). (2) 결과 파일을 저장소에 커밋(매일 커밋이 생기고 main push마다 배포가 돌아감). (3) 실패할 때마다 AI가 자동으로 PR(해외 서버라 잘못된 PR과 사용량이 생김).
- **결과**: 점검 서버가 미국이라 해외 접속을 막는 채널은 늘 실패로 보이지만, 기준과의 차이만 알리므로 알림이 시끄럽지 않다. 한국에서만 생기는 변화(예: 국내 전용 주소가 바뀜)는 놓칠 수 있다. 공개 저장소에 60일 활동이 없으면 정기 실행이 멈춘다(12 §9.1).


### ADR-18 자체 도메인 `k-iradio.dhal.kr`: 가비아에서 등록하고 DNS는 Cloudflare가 맡는다 (2026-12-11)
- **상황**: `workers.dev` 주소는 길고 계정 서브도메인이 드러난다. Worker에 자체 도메인을 붙이려면 그 도메인의 DNS를 Cloudflare가 맡아야 한다.
- **결정**: `dhal.kr`을 가비아에서 등록하고(Cloudflare Registrar는 `.kr`을 팔지 않는다) 네임서버를 Cloudflare로 바꾼다. Worker에는 `wrangler.jsonc`의 `routes`에 `k-iradio.dhal.kr`을 Custom Domain으로 둔다. `workers.dev` 주소는 그대로 둔다.
- **대안**: (1) 대시보드에서만 연결(설정 파일과 실제가 달라진다). (2) Cloudflare Registrar에서 `.com` 구입(원가, 네임서버 변경이 필요 없지만 `.kr`이 아니다). (3) 도메인 루트 `dhal.kr`에 연결(도메인을 다른 용도로 쓸 수 없게 된다).
- **결과**: DNS 레코드와 인증서는 배포 때 Cloudflare가 만든다. 도메인을 갱신하지 않으면 자체 주소가 끊긴다(만료 2027-12-11, 11 R-22). 그때도 `workers.dev` 주소는 열린다.

### ADR-19 정기 점검은 집 NAS를 Tailscale 출구로 삼아 한국 IP로 돌린다 (2026-12-11)
- **상황**: GitHub Actions 서버는 미국에 있어 해외 접속을 막는 채널 47개(KBS 지역국 40개 등)가 늘 실패로 나온다(이슈 #1, 2026-12-10). 이 채널들을 예외로 두면 진짜 고장도 놓친다.
- **결정**: 점검 작업을 Tailscale 망에 임시 기기(`tag:ci`)로 붙이고, 인터넷 출구를 집 Synology NAS로 바꾼 뒤 점검한다(`tailscale/github-action@v4`, `tailscale set --exit-node`). 점검 위치(나라 코드)를 결과에 남기고, 한국을 거치지 못한 날은 비교하지 않는다(`check-report.js`). 정책 파일로 `tag:ci`는 인터넷 출구만 쓰게 막는다.
- **대안**: (1) 해외 제한 채널 예외 목록(진짜 고장을 놓친다). (2) 이 PC나 NAS에서 점검해 이슈에 올리기(GitHub 토큰을 집에 두고 실행 기록이 흩어진다). (3) NAS를 GitHub 자체 실행기로 등록(공개 저장소에서는 남의 PR 코드가 집에서 돌 위험이 있어 GitHub가 권하지 않음). (4) 상용 VPN 서울 서버(유료, VPN 대역을 막는 방송사가 있음). (5) 한국 클라우드 VM(데이터센터 IP, 관리 부담).
- **결과**: 가정용 한국 IP라 방송사 차단 가능성이 가장 낮고, 실행 기록과 알림은 GitHub에 그대로 모인다. NAS가 꺼지거나 Tailscale이 끊기면 그날은 미국에서 점검하고 알린다(11 R-23). 실행 기록이 공개라 집 IP가 찍히지 않게 나라 코드만 출력한다.

### ADR-20 검색 노출: 첫 화면 HTML에 제목·설명·대표 주소를 넣고, 검색엔진 등록은 사람이 한다 (2026-12-11)
- **상황**: "한국 인터넷 라디오"로 검색했을 때 나오게 하고 싶다. 기존 제목은 `라디오`, 설명은 한 줄뿐이었고, robots.txt·sitemap.xml이 없었다. 같은 페이지가 workers.dev 주소에서도 열린다.
- **결정**: `index.html`에 검색어가 들어간 제목·설명, `canonical`(대표 주소 `https://k-iradio.dhal.kr/`), Open Graph, JSON-LD(`WebSite`), 화면에 보이지 않는 `h1`을 넣는다. `public/robots.txt`(방송사 서버로 요청이 가는 `/api/stream`·`/api/listen`·`/api/nowplaying`은 수집 제외)와 `public/sitemap.xml`을 둔다. Google Search Console·네이버 서치어드바이저 등록은 계정이 필요해 사람이 한다(12 §10).
- **대안**: (1) 채널마다 페이지를 만들어 "KBS 1FM 듣기" 같은 검색어로도 걸리게 하기(페이지·주소 설계가 커서 나중에). (2) workers.dev 주소를 자체 도메인으로 넘기기(canonical로 충분).
- **결과**: 검색엔진이 대표 주소 하나만 색인한다. 탭 제목도 `{채널명} | k-iradio`로 바뀐다(07 §3). 일반 검색어 순위는 경쟁 사이트와 외부 링크에 달려 있어 보장되지 않는다.

### ADR-21 프로그램 이름은 프로그램이 끝날 때 묻고, 배포에서는 곡 정보만 끈다 (2026-12-14)
- **상황**: ADR-15로 배포에서는 방송 정보를 통째로 껐다. 그런데 프로그램은 보통 1시간 이상 이어지고, 방송사 API가 시작·끝 시각을 함께 준다(KBS·MBC·SBS·CBS 모두 `HH:MM`). 30초마다 묻던 것은 몇 분마다 바뀌는 곡 정보 때문이었다. KBS 온에어 페이지는 처음 열 때 한 번 받고 5분마다 다시 받는다(채널 설정 `meta_refresh_sec` 300, 2026-12-14 확인).
- **결정**: 서버가 프로그램이 끝날 때까지 남은 초(`program.secondsLeft`, 서버 시계로 KST 계산)를 함께 준다. 화면은 재생을 시작할 때 한 번 묻고, 남은 시간 + 5초 뒤에 다음 프로그램을 묻는다. 그때 끝난 프로그램이 또 오면(`secondsLeft` 0) 1분 뒤, 끝 시각을 모르거나 요청이 실패하면 10분 뒤 다시 묻는다. 탭이 다시 보이면 한 번 묻는다. 곡 정보는 스위치 `FEATURE_SONG_INFO`로 따로 두고, 켜진 서버에서 곡 정보를 주는 채널(`hasSong`, MBC 본사 3채널)만 30초마다 묻는다. 배포는 `FEATURE_NOW_PLAYING=on`, `FEATURE_SONG_INFO=off`다.
- **대안**: (1) KBS처럼 5분마다 묻기. 단순하지만 1시간에 12건이고, 바뀐 뒤 최대 5분 늦게 보인다. (2) 남은 시간을 화면이 계산하기. 사용자 기기 시계가 틀리면 어긋난다. (3) 방송사 API를 브라우저가 직접 부르기. KBS·SBS는 CORS를 허용하지만 MBC·CBS는 막혀 있어 방송사마다 길이 갈린다.
- **결과**: 요청은 재생 시작 1건과 프로그램이 바뀔 때 1~2건이다(서버가 방송사 응답을 60초 캐시하므로 바뀐 직후 이전 프로그램이 오면 1분 뒤 한 번 더). 1시간 듣는 데 2~3건으로, 30초 방식(120건)의 약 1/50이다. 편성표에 없는 짧은 코너(뉴스·날씨 등)는 따로 보이지 않는다. 방송사가 끝 시각을 틀리게 주면 그만큼 늦거나 일찍 바뀐다. 다른 방송사에 방송 정보를 붙여도 묻는 시점은 이 규칙을 그대로 따른다.

### ADR-22 보이는 라디오가 지금 나오는지는 방송 정보 응답에 덧붙인다 (2026-12-14)
- **상황**: 보이는 라디오는 프로그램에 따라 켜지고 꺼진다(MBC는 한 번에 한 채널만, CBS는 편성표의 프로그램별, KBS 1FM은 주소가 404·500). 지금까지는 전환 버튼을 눌러야 알 수 있었다.
- **결정**: `/api/nowplaying` 응답에 `bora`(`true` 나옴 | `false` 안 나옴 | `null` 모름·해당 없음)를 덧붙인다. 확인은 전환 버튼과 같은 `videoUrl`(30초 재사용)로 한다. 화면은 이 값으로 전환 버튼을 강조(점과 강조색)하거나 흐리게("보이는 라디오 없는 시간") 표시한다. 흐린 버튼도 누를 수 있고, 누르면 다시 확인한다. 프로그램 정보가 없는 보이는 라디오 채널(iFM)도 재생을 시작할 때 한 번 묻는다(그 뒤에는 탭이 다시 보일 때만).
- **대안**: (1) 별도 API(`/api/bora/{id}`). 요청이 하나 더 생긴다. (2) 채널 목록의 모든 보이는 라디오 채널을 미리 확인해 카드 배지에 표시. 듣지 않는 채널까지 방송사에 묻게 된다.
- **결과**: Worker 요청은 늘지 않는다. 방송사 요청은 보이는 라디오 채널의 방송 정보마다 1~2건(주소 받기와 확인) 늘지만 30초 재사용된다. 영상이 프로그램 중간에 켜지거나 꺼지면 다음 프로그램이 될 때까지 표시가 늦다(누르면 바로 확인된다).

### ADR-23 지역 MBC·지역민방 프로그램 정보는 각 홈페이지의 편성표를 읽는다 (2026-12-14)
- **상황**: 지역 MBC는 본사 API에 없고, 자체 편성(지역 프로그램)과 본사 중계가 섞여 있어 본사 편성표를 쓸 수 없다. 16곳 중 8곳만 편성표를 HTML로 내고, 나머지는 이미지·PDF다(03 §2.2).
- **결정**: HTML 편성표를 내는 8곳을 형식 4가지로 읽는다(`src/schedule.js`). 주소는 채널 데이터(`MBC_LOCALS`의 `schedule`)에 둔다. 끝 시각은 다음 프로그램의 시작으로 정하고, 5분 이하 토막은 앞 프로그램에 붙인다(묻는 횟수와 깜박임을 줄인다). 편성표는 1시간 캐시한다.
- **대안**: (1) 본사 편성표에 지역 시간대만 손으로 덮어쓰기. 매주 특집과 반기 개편을 손으로 따라가야 한다. (2) 이미지 OCR. 정확도와 유지 비용이 맞지 않는다.
- **결과**: 지역 MBC 8곳 16개 채널에 프로그램 이름이 보인다. 홈페이지 HTML이 바뀌면 해당 형식만 실패하고(재생에는 영향 없음) 파서를 고쳐야 한다. 배포 Worker가 해외에서 실행되면 홈페이지가 접속을 막을 수 있다(11 R-24).
- **추가(같은 날)**: 지역민방도 같은 사정이라(SBS 편성에 지역 프로그램을 섞음) 같은 모듈에 형식 7가지를 더했다. 9곳 10개 중 8개가 HTML·JSON 편성표를 낸다(03 §2.3). 날짜와 무관한 손 편집 표만 있는 JTV·G1은 뺐다. 끝 시각을 주는 JSON은 빈 시간을 그대로 비운다. 모듈과 제공자 이름을 `mbclocal.js`·`mbcLocal`에서 `schedule.js`·`schedule`로 바꿨다.
- **추가(EBS)**: EBS FM·반디도 같은 모듈로 읽는다(형식 `ebs`, JSON). 날짜 인자가 없어 목록의 `onairDate`가 볼 날짜와 다르면 버린다.
- **추가(CBS)**: 지역 CBS 16개는 각 사이트가 부르는 CBS 앱 API(형식 `cbsApp`, 지역국 번호)를 읽는다(03 §2.5). 본사 CBS(`cbs` 제공자)도 같은 합치기 규칙을 쓰도록 `programAt`을 내보냈다(매시 5분 뉴스로 프로그램이 끊겨 보이지 않게).

### ADR-24 영상 스트림을 소리로 들을 때는 가장 낮은 화질만 받는다 (2026-12-14)
- **상황**: EBS FM은 소리 전용 주소가 없고 보이는 라디오 영상(최대 1280×720, 2Mbps)만 있다(03 §2.4). `<audio>`로 재생해도 hls.js가 가장 높은 화질을 받아 휴대폰 데이터를 낭비했다(측정: 소리 재생 중 `chunklist_b2000000`만 요청).
- **결정**: hls.js가 플레이리스트를 읽은 뒤, 소리 재생이고 화질 단계에 높이가 있으면 `autoLevelCapping = 0`으로 가장 낮은 단계만 받는다. EBS FM은 같은 주소를 `bora`로도 둬서 영상으로도 볼 수 있게 한다.
- **대안**: 서버에서 영상을 빼고 소리만 넘기기. 스트림 프록시가 필요해 무료 플랜과 구조(스트림은 브라우저가 직접 받음)에 맞지 않는다.
- **결과**: EBS FM 소리 재생은 0.5Mbps(640×360) 단계만 받는다. 보이는 라디오로 바꾸면 다시 화질을 고른다(720p 확인). 네이티브 HLS(iOS Safari)는 화질을 고를 수 없어 그대로다.

### ADR-25 주파수는 재생 바 상태 뒤에 두고, 폰 폭에서는 볼륨 슬라이더를 뺀다 (2026-12-14)
- **상황**: 운영자가 주파수 표시를 원했다. 채널 카드에 넣으면 목록이 복잡해진다. 재생 바는 폰 세로(320~390px)에서 이미 좁아 320px에서 채널 이름이 잘렸다("JIBS 뉴파…"). 같은 채널이 지역마다 다른 주파수로 나가는 곳이 많다(예: JIBS 제주 101.5·서귀포 98.5, G1 춘천·강릉·원주).
- **결정**: 테마 버튼을 폰 폭에서 아이콘만 남긴 것과 같은 종류의 규칙으로 정한다.
  1. 폰 폭(480px 이하)에서는 볼륨 슬라이더를 숨기고 음소거 버튼만 둔다. 음량은 기기 버튼으로 바꾼다(아이폰은 원래 페이지가 음량을 못 바꾼다).
  2. 주파수는 상태 줄("재생 중") 뒤에 흐린 글씨로 붙인다. 새 줄을 만들지 않아 재생 바 높이는 그대로다. PC도 같은 자리다.
  3. 자리가 모자라면 덜 중요한 것부터 줄인다: 채널 이름 > 상태(오류 포함) > 프로그램 > 주파수. 주파수 문구는 모두(2개까지, "FM 101.5 · 98.5MHz") → 대표와 개수("FM 105.1MHz 외 2") → 단위 없이("FM 105.1 외 2") 순서로 한 줄에 들어가는 첫 것을 쓰고, 다 안 들어가면 숨긴다. 숫자를 말줄임으로 자르지 않는다(잘린 주파수는 잘못 읽힌다). 오류일 때는 숨긴다.
  4. 누르면 지역별 전체 목록("제주 FM 101.5MHz · 서귀포 FM 98.5MHz")을 알림으로 4초, 마우스를 올리면 툴팁으로 보인다.
  5. 전국 채널(국방FM·EBS FM·아리랑)은 고른 권역의 주파수만 보인다(운영자 결정, 2026-12-14). 수도권에서 EBS FM은 "FM 104.5MHz", 부산·울산·경남에서는 "FM 107.7MHz 외 3". 권역 탭을 바꾸면 따라 바뀐다. 그 권역에 주파수가 없으면 숨긴다(예: 부산·울산·경남의 국방FM, 수도권의 아리랑). 데이터는 전국 채널만 권역 id별로 적는다.
  6. 데이터는 채널마다 대표(방송국 본거지) 먼저, 주요 송출 지역만 최대 4개(`src/freq.js`, 06 §2 주파수). 출처에서 확인한 값만 적는다. 인터넷 전용 채널은 적지 않는다.
  7. AM은 FM이 없는 채널만 적는다(운영자 결정, 2026-12-14). 지금은 KBS 한민족방송(AM 972·1170)뿐이다. FM이 있는 채널에 AM을 적으면 서버 시작 시 오류로 멈춘다.
- **대안**: (가) 채널 이름 옆 — 390px에서 이름이 "J.."로 잘림. (나) 상태 줄에 두고 슬라이더 유지 — 390px에서 "FM 101.5 ·…", 320px에서 "F…". (다) 전국 채널에 대표 지역을 붙여 모든 권역에서 같은 값 보이기("서울·경기 FM 96.7MHz 외 3") — 처음 구현했으나, 수도권에서 EBS FM을 골라도 전국 주파수가 "외 3"과 목록으로 나와 운영자가 고른 권역 것만 보이게 바꿨다.
- **결과**: 166개 채널에 주파수가 있다. 390px에서 채널 이름·프로그램·주파수가 모두 보인다(JIBS "FM 101.5 · 98.5MHz", KBS 한민족방송 "AM 972 · 1170kHz"). 320px은 단위 없는 형식("FM 101.5 외 1"). 320px에서 잘리던 이름("JIBS 뉴파워FM", "G1 프레쉬FM")도 다 보인다. 안드로이드 폰에서 페이지 안 슬라이더로 음량을 바꾸던 동작(FR-07, 2026-12-10)은 없어진다.

