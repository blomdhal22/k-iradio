# 12. 운영·유지보수 가이드

> 문서 번호 DOC-12 · 버전 1.0 · 작성일 2026-12-09

## 1. 실행과 중지

```bash
cd k-iradio      # GitHub 저장소 k-iradio를 받은 폴더
npm install      # 처음 한 번, 또는 package.json이 바뀌었을 때
npm start        # 실행 → http://localhost:3000
```

- 중지: 서버를 실행한 터미널에서 `Ctrl+C`
- 개발 중: `npm run dev`는 파일이 바뀌면 서버를 자동으로 다시 시작한다.
- 서버를 다시 시작하면 주소 캐시가 비워진다.

| 환경 변수 | 예 | 설명 |
|---|---|---|
| `PORT` | `PORT=8080 npm start` | 다른 포트로 실행 |
| `HOST` | `HOST=0.0.0.0 npm start` | 같은 네트워크의 다른 기기(휴대폰 등)에서 `http://{PC의 IP}:3000`으로 접속. 쓰지 않을 때는 기본값(127.0.0.1)으로 되돌린다 |
| `FEATURE_NOW_PLAYING` | `FEATURE_NOW_PLAYING=off npm start` | 지금 프로그램 이름을 끈다(기본 켬). 끄면 곡 정보도 꺼진다(§8.8) |
| `FEATURE_SONG_INFO` | `FEATURE_SONG_INFO=off npm start` | 곡 정보("지금 곡 보기" 아이콘)만 끈다(기본 켬, Cloudflare 배포도 켬, §8.8) |

### 같은 네트워크의 다른 기기에서 접속

1. `HOST=0.0.0.0 npm start`로 실행한다. 시작 메시지에 `같은 네트워크에서: http://192.168.x.x:3000`이 나온다(도커·가상 브리지 주소는 뺀다).
2. 방화벽(ufw)이 켜져 있으면 같은 대역에만 포트를 연다: `sudo ufw allow from 192.168.0.0/24 to any port 3000 proto tcp`. 다 쓰고 나면 `sudo ufw delete allow from 192.168.0.0/24 to any port 3000 proto tcp`로 닫는다.
3. 휴대폰 등은 PC와 같은 Wi-Fi에 연결한 뒤 그 주소를 연다. 공유기의 "AP 격리(게스트 네트워크)"가 켜져 있으면 기기끼리 통신할 수 없다.
4. 스트림은 각 기기가 방송사에서 직접 받으므로, 페이지 주소가 바뀌어도 CORS가 막히는지 `ORIGIN=http://192.168.x.x:3000 npm run check`로 확인할 수 있다.

주의할 점:
- `http://192.168.x.x`는 보안 컨텍스트(HTTPS·localhost)가 아니라서 Clipboard API를 쓸 수 없다. URL 복사는 `execCommand('copy')` 대체 경로로 동작한다.
- 인증이 없으므로 공용 Wi-Fi(카페 등)에서는 `HOST=0.0.0.0`으로 띄우지 않는다. 밖에서도 쓰려면 §8의 Cloudflare 배포를 쓴다.

## 2. 서버 로그

서버 콘솔에는 시작 메시지와 주소 발급 실패만 남는다.

```
라디오 서버 실행 중: http://localhost:3000  (채널 191개)
  프로그램 이름(FEATURE_NOW_PLAYING): 켬
  곡 정보(FEATURE_SONG_INFO): 켬
  같은 네트워크에서: http://192.168.0.154:3000      ← HOST=0.0.0.0일 때만
[stream] kbs-1fm: cfpwwwapi.kbs.co.kr 응답 500
[stream] sbs-powerfm (bora): The operation was aborted due to timeout
```

같은 방송사의 해석기 채널이 한꺼번에 실패하면 주소 발급 API가 바뀌었을 가능성이 크다(R-02).
Cloudflare에 배포한 Worker의 로그는 대시보드에서 본다(§8.4).

## 3. 정기 점검

**매일 06:17(한국 시간)에 GitHub Actions가 자동으로 점검**하고, 지난번과 달라진 것을 이슈로 알린다(§9). 직접 돌릴 때는 아래처럼 한다.

```bash
npm run check                # 전체
npm run check -- mbc         # id에 mbc가 들어간 채널만
npm run check -- kbs-1fm     # 특정 채널
npm run check -- --retry     # 실패한 것만 20초 뒤 한 번 더(잠깐 끊긴 것을 실패로 세지 않음)
npm run check -- --json r.json   # 결과를 JSON으로도 저장(정기 점검 봇이 읽음)
```

| 결과 | 뜻 | 할 일 |
|---|---|---|
| `OK` | 플레이리스트와 첫 조각까지 정상 | 없음 |
| `WARN` | 서버가 중간 인증서를 보내지 않음. Node는 거부하지만 브라우저는 보통 재생 | 브라우저에서 한 번 재생해 확인 |
| `OFF` | 보이는 라디오·영상 채널이 지금 영상을 내보내지 않음(프로그램 시간 아님). 고장이 아님 | 없음. 영상 프로그램 시간에 다시 점검하면 `OK`가 되어야 한다. 계속 `OFF`면 주소가 바뀌었는지 조사 |
| `FAIL ... 404` | 주소가 없어짐 | §4 주소 수정 |
| `FAIL ... 403` | 접근 거부. 일시적이거나 주소 정책 변경 | 다시 점검 → 계속되면 §4 |
| `FAIL ... 5xx` | 방송사 서버 오류 | 시간을 두고 다시 점검 |
| `FAIL ... 시간 초과` | 서버 무응답 | 다시 점검. curl로는 되는지 비교(§6) |
| `FAIL ... CORS 불허` | 브라우저 재생 불가 | 다른 주소를 찾거나 이슈로 기록 |
| `FAIL ... 올바른 스트림 URL을 받지 못했습니다` | 주소 발급 API 응답 형식이 바뀜 | §5 해석기 수정 |

점검 결과는 [주간 점검 보고 양식](templates/weekly-status.md)의 "채널 점검 결과"에 적고, 새 실패는 [11 이슈 목록](11-risks-and-issues.md)에 추가한다.

## 4. 채널 주소가 바뀌었을 때

1. **새 주소 찾기**
   - 방송사 홈페이지의 온에어(라이브) 페이지를 Chrome으로 연다.
   - `F12` → Network 탭 → 필터에 `m3u8` 입력 → 재생 버튼을 누른다.
   - 나타난 `.m3u8` 요청의 주소를 복사한다. 주소에 `token`, `Policy`, `Signature` 같은 값이 붙어 있으면 시간이 지나면 만료되는 주소이므로 고정 주소로 쓸 수 없다(§5 해석기 필요).
2. **브라우저 재생 가능 여부 확인**
   ```bash
   curl -s -D - -o /dev/null -H "Origin: http://localhost:3000" "{새 주소}" | grep -iE "^HTTP|access-control"
   ```
   상태가 200이고 `access-control-allow-origin`이 `*` 또는 `http://localhost:3000`이어야 한다.
3. **데이터 수정**: `src/stations.js`에서 해당 채널의 `source`를 새 주소로 바꾼다. id는 바꾸지 않는다.
4. **점검**: `npm run check -- {채널 id}`
5. **확인**: 서버를 다시 시작하고 브라우저에서 재생한다.
6. 관련 이슈를 "해결"로 옮긴다.

## 5. 채널 추가

### 5.1 고정 주소 채널

해당 그룹 배열에 항목을 넣는다. 예: CBS 그룹에 채널 추가

```js
// src/stations.js 의 CBS_STATIONS 배열 안
{ id: 'cbs-sfm-example', name: '예시CBS 표준FM', regions: ['gangwon'], source: cbsUrl('example') },
```

- id 규칙은 [06 §4](06-data-design.md)를 따른다. 중복이면 서버가 시작하지 않는다.
- `regions`에는 06 §1의 권역 id를 쓴다. 모든 권역에 보이려면 `ALL`(= `['*']`).
- 보이는 라디오가 있으면 `bora`에 주소를 넣는다. 화면에 전환 버튼이 자동으로 생긴다.

### 5.2 토큰 방식 채널(새 해석기)

1. `src/resolvers.js`의 `RESOLVERS`에 함수를 추가한다. 옵션 객체를 받아 URL 문자열을 돌려준다. 네트워크 호출은 `fetchText`를 쓴다(타임아웃·User-Agent 포함).
   ```js
   async example({ channel }) {
     return fetchText(`https://api.example.co.kr/live?ch=${channel}`);
   },
   ```
2. 채널 데이터에 `source: { resolver: 'example', channel: 'fm' }`처럼 넣는다.
3. 결과는 서버가 자동으로 캐시하고(주소에 적힌 만료 시각의 절반, 최대 12시간. 읽을 수 없는 토큰은 30분), URL 형식 검사도 자동으로 한다. 날짜 등으로 바로 계산하는 해석기라 캐시가 필요 없으면 `src/resolvers.js`의 `cacheTtlMs`에서 0을 돌려주게 한다(부산MBC 참고).
4. `npm run check -- {id}`로 확인하고, [06 §5](06-data-design.md) 해석기 표에 추가한다.

### 5.3 권역 추가

`src/regions.js`에 `{ id, name }`을 추가한다. 배열 순서가 탭 순서다.

## 6. 문제 해결

| 증상 | 확인할 것 |
|---|---|
| 페이지가 열리지 않음 | 서버가 실행 중인지 터미널을 확인. 포트 충돌(`EADDRINUSE`)이면 `PORT=3001 npm start` |
| "채널 목록을 불러오지 못했습니다" | 서버가 꺼졌거나 다른 포트로 열었음. 주소창의 포트 확인 |
| 모든 채널이 재생되지 않음 | `npm install`을 했는지(`/vendor/hls.min.js`가 404면 hls.js 없음). 인터넷 연결 확인 |
| 특정 채널만 "재생할 수 없습니다" | `npm run check -- {id}`로 원인 확인 → §3 표 |
| "스트림 주소를 가져오지 못했습니다" | 서버 콘솔의 `[stream]` 로그 확인. 방송사 API 장애나 규격 변경 |
| "재생 버튼을 눌러 주세요" | 브라우저 자동재생 차단. 재생 버튼을 누르면 된다 |
| 오래 듣다가 끊김 | 토큰 만료. 자동으로 1회 재시도한다. 계속 끊기면 재생 버튼으로 다시 연결 |
| curl로는 되는데 점검·브라우저에서 시간 초과 | 서버가 특정 헤더를 거부할 수 있음. `-H "sec-fetch-mode: cors"`를 붙여 curl로 비교(ISS-02 사례) |
| HTTPS 주소(배포)에서 새 탭(↗) 채널이 새 탭에서도 재생되지 않음 | 브라우저 내장 플레이어가 그 스트림을 못 다루는 경우다(Firefox는 HLS 전부. Linux Chrome은 FEBC 등 일부, ADR-11). 로컬(`npm start`)에서 듣거나, 채널명 옆 복사 아이콘으로 URL을 복사해 VLC 등으로 연다 |
| 로컬 Node에서는 되는데 Worker에서만 안 되는 채널 | `npm run check:api -- {Worker 주소}`로 비교. TLS 오류면 방송사 서버의 TLS 설정 문제일 수 있다(ISS-13 사례). Worker 로그의 `[stream]` 줄 확인 |
| 원인을 직접 보고 싶음 | 브라우저 `F12` → Network 탭에서 `/api/stream/{id}` → `.m3u8` → 조각 파일 요청의 상태를 본다 |

## 7. 의존성 업데이트

```bash
npm outdated          # hls.js 새 버전 확인
npm update hls.js     # 같은 주 버전(1.x) 안에서 업데이트
```

업데이트 후에는 [10 테스트 계획서](10-test-plan.md)의 브라우저 시나리오(TC-UI)를 다시 실행한다.

wrangler(배포 도구)는 `npm update wrangler`로 올린다. 올린 뒤 `npm run cf:check`와 `npm run cf:dev`로 확인한다. `wrangler.jsonc`의 `compatibility_date`는 Workers 런타임 동작 기준일이다. 올리면 런타임 동작이 바뀔 수 있으니 올린 뒤 TC-CF를 다시 실행한다.

## 8. Cloudflare 배포 (2026-12-10 추가)

### 8.1 구성

- GitHub 저장소 `blomdhal22/k-iradio`(공개)의 `main`에 push하면 Cloudflare Workers Builds가 받아서 배포한다. 작업은 `k-iradio-next`에 모았다가 릴리즈할 때 `main`에 합친다(§8.6). 배포 주소는 `https://k-iradio.dhal.kr`이고, `https://k-iradio.{서브도메인}.workers.dev`도 열린다(§8.9).
- `public/`의 파일은 Cloudflare가 바로 준다. `/api/*`만 Worker(`src/worker.js`)가 처리한다. 설정은 `wrangler.jsonc`(04 §8).
- 이 PC의 git은 원격 주소가 `git@github-blomdhal22:`이면 개인 계정 키와 개인 커밋 신원을 쓴다(`~/.ssh/config`의 `Host github-blomdhal22`, `~/.gitconfig`의 `includeIf`). 회사 저장소에는 영향이 없다.

### 8.2 push 전에 로컬에서 확인

```bash
npm run cf:dev                     # 로컬 Worker: http://127.0.0.1:8787 (Ctrl+C로 중지)
npm run check:api -- http://127.0.0.1:8787   # 전체 채널 주소가 나오는지
npm run cf:check                   # 배포 설정 검증(실제 배포 안 함, 계정 불필요)
```

- 로컬 Worker는 Cloudflare 계정 없이 돈다. KV와 Rate Limiting은 `.wrangler/` 폴더에 흉내 낸다.
- HTTPS 동작(새 탭(↗) 채널)까지 보려면 `npx wrangler dev --local-protocol https --port 8788`로 띄우고 https://127.0.0.1:8788 을 연다. 자체 서명 인증서라 브라우저 경고가 한 번 나온다.
- 로컬 Worker의 외부 연결은 이 PC에서 바로 나가므로, 방송사가 Cloudflare를 막는지는 배포 후에만 알 수 있다(§8.4).

### 8.3 처음 한 번: Cloudflare 연결

대시보드 메뉴 이름은 바뀔 수 있다. 아래는 2026-12 기준 흐름이다.

1. https://dash.cloudflare.com/sign-up 에서 가입하고 이메일을 인증한다. 무료 요금제(Workers Free)면 된다.
2. **Workers & Pages** 오른쪽 **Account details → Subdomain**이 주소의 `{서브도메인}`이다. 기본값에 계정 이름이 들어가므로, 주소에 드러나는 것이 싫으면 옆의 연필 아이콘으로 바꾼다. 계정의 모든 Worker 주소에 붙고, 나중에 바꾸면 주소가 모두 바뀌므로 Worker를 만들기 전에 정한다. 서브도메인 없이 쓰려면 도메인을 사서 연결해야 한다(§8.9).
3. **Workers & Pages → Create → Import a repository**에서 GitHub를 연결한다. GitHub 앱 설치 화면에서는 개인 계정(blomdhal22)을 고르고 **Only select repositories → k-iradio**만 허용한다.
4. 프로젝트 설정:

   | 항목 | 값 |
   |---|---|
   | Project name | `k-iradio` (`wrangler.jsonc`의 `name`과 같아야 한다) |
   | Build command | 비움(빌드는 `npm install`의 `postinstall`과 `wrangler deploy`가 알아서 한다) |
   | Deploy command | `npx wrangler deploy`(기본값) |
   | Preview command | `npx wrangler preview`(기본값) |
   | Enable Preview builds | 켬(`main`이 아닌 브랜치를 push하면 미리보기 주소가 생긴다, §8.6) |
   | Protect with Cloudflare Access | 끔(켜면 접속할 때 로그인을 요구한다. Zero Trust 설정이 먼저 필요, I-12) |

   **Advanced settings**(펼치면 나옴)는 기본값 그대로 둔다.

   | 항목 | 값 |
   |---|---|
   | Path | `/` (`wrangler.jsonc`가 있는 위치. 저장소 맨 위) |
   | API token | Create new token(빌드 서버가 배포에 쓸 토큰을 자동으로 만든다), 이름은 비움 |
   | Variable name / value | 비움(빌드 변수 필요 없음) |

   배포 브랜치(production branch)는 만드는 화면에 없고 저장소의 기본 브랜치(`main`)가 자동으로 들어간다. 만든 뒤 Worker의 **Settings → Builds → Production branch**에서 확인·변경한다. 같은 화면에 Build configuration(명령·Root directory), Build watch paths(기본: 전체 포함, `node_modules/**`·`.git/` 제외), API token이 있다(2026-12-10 화면 기준).

   KV 네임스페이스는 첫 배포 때 `k-iradio-stream-cache`라는 이름으로 자동 생성되어 `STREAM_CACHE`에 연결되고, Rate Limiting 바인딩 `FRESH_LIMITER`도 무료 요금제에서 그대로 붙었다(Overview의 Bindings, 2026-12-10 확인).

   첫 배포 직후 화면에서 본 것(2026-12-10):
   - **Deployments**에 "Manually deployed"(Dashboard) 2개와 "Build"(main) 1개가 생긴다. 앞의 둘은 대시보드가 Worker를 만들 때 올린 자리 표시용이고, 실제 앱은 Build 쪽이다.
   - Overview·Domains에 workers.dev가 꺼진 것("No URLs enabled", Disabled)으로 보였지만 주소는 열렸다. 화면을 새로 고치면 맞게 나온다. 켜고 끄는 것은 `wrangler.jsonc`의 `workers_dev`·`preview_urls`가 정하고, 배포할 때마다 그 값으로 맞춰진다.
   - Settings → Builds의 API token이 "Configured API token unavailable"로 보였다. 다음 push의 빌드가 인증 오류로 실패하면 그 아래 **Create new token**으로 새로 만든다(§8.5).

5. 배포를 시작하고 빌드 로그를 본다. 끝나면 나오는 주소를 연다.

### 8.4 배포 후 확인 (TC-CF-08)

```bash
APP=https://k-iradio.dhal.kr
npm run check:api -- $APP          # ① 전체 채널. 첫 줄에 Cloudflare 데이터센터 코드(ICN=서울, NRT=도쿄, LAX=로스앤젤레스 등)
curl -s $APP/cdn-cgi/trace | grep -E '^(colo|loc)='   # 지금 접속이 간 데이터센터(colo)와 접속 위치(loc)
for i in $(seq 13); do curl -s -o /dev/null "$APP/api/stream/kbs-2fm?bora=1&fresh=1"; done   # ④ IP 제한
```

| 번호 | 확인 | 보는 곳 | 기대 |
|---|---|---|---|
| ① | 방송사 API가 Cloudflare 접속을 막지 않음 | `check:api` 결과 | 실패 0(방송사 쪽 장애는 `npm run check`와 같은 채널만). 해외 데이터센터면 KBS 지역국 40개가 `DIRECT`(502 + `direct`)로 나온다. 화면에서 재생되면 정상이다(⑦, ISS-14) |
| ② | CPU 한도 | 대시보드 → Worker → **Observability**(기본 보기 Events). 검색창에 `nowplaying/cbs`를 넣고 요청을 펼쳐 `$workers.cpuTimeMs`(CPU)·`wallTimeMs`(방송사 응답 대기 포함 전체 시간), 1102 오류 여부를 본다. 502·503 응답은 요청 자체가 level `error`로 표시된다 | 10ms 이하, 1102 없음(R-15) |
| ③ | KV 자동 생성 | **Storage & Databases → KV**(제목 Workers KV). 두 번째 배포 뒤에도 네임스페이스가 하나. 오른쪽 Usage에 그날의 읽기·쓰기 횟수가 나온다 | 하나(R-18). 2026-12-10 배포 세 번 뒤 하나, 읽기 198·쓰기 19 |
| ④ | `fresh=1` IP 제한 | Observability에서 `[fresh] IP별 한도 초과` | 3번 안팎(제한은 데이터센터별 근사치) |
| ⑤ | 미리보기 | 브랜치 push 뒤 GitHub 커밋 상태나 대시보드의 미리보기 주소 | 동작 |
| ⑥ | 화면 | 배포 주소를 브라우저로 열기 | 새 탭(↗) 배지 18개(2026-12-15부터), 누르면 새 탭에서 열림, https 채널 재생(TC-UI-31~33) |
| ⑦ | KBS 지역 채널 | 배포 주소에서 부산 KBS 1FM 등 KBS 지역 채널 재생 | 재생. 개발자 도구 Network에 `cfpwwwapi.kbs.co.kr` 요청이 보이면 브라우저 직접 조회로 받은 것(TC-CF-09) |

결과는 10 §6 TC-CF-08에 적는다.

### 8.5 배포가 실패하거나 동작이 이상할 때

| 증상 | 조치 |
|---|---|
| 빌드 로그에 KV 네임스페이스 관련 오류 | 대시보드 **KV → Create**로 네임스페이스를 만들고, 그 ID를 `wrangler.jsonc`의 `kv_namespaces`에 `"id": "…"`로 넣어 push |
| 빌드 로그에 `ratelimits` 관련 오류 | `wrangler.jsonc`에서 `ratelimits` 블록을 빼고 push. 코드는 바인딩이 없으면 IP 제한만 빼고 동작한다 |
| 대시보드 Worker 이름이 `k-iradio`가 아님 | `wrangler.jsonc`의 `name`과 대시보드 이름을 맞춘다(다르면 빌드가 실패한다) |
| 특정 방송사만 502 | Observability에서 `[stream] {id}: 원인`. 403·연결 거부면 그 방송사가 Cloudflare를 막는 것(R-12) |
| KBS 지역 채널만 502(`check:api`에 `DIRECT`) | Worker가 해외 데이터센터에서 돌 때 생긴다(ISS-14). 화면은 브라우저가 KBS에 직접 물어 재생하므로 조치할 필요 없다. 화면에서도 재생되지 않으면 KBS가 브라우저 직접 호출을 막은 것이다(04 ADR-14) |
| push했는데 빌드가 인증 오류로 실패 | Settings → Builds → API token에서 **Create new token** 후 다시 빌드(Deployments에서 재시도하거나 다시 push) |
| 대시보드에 workers.dev가 꺼져 있다고 나옴 | 화면을 새로 고친다. 실제 상태는 `curl -sI $APP`로 확인. 켜고 끄기는 `wrangler.jsonc`의 `workers_dev`로 한다 |
| 1102(CPU 초과) | 어떤 API인지 확인. CBS 정보면 I-11 |
| 하루 중간부터 API가 1027 | 하루 요청 10만 건 초과(R-16). 09:00(KST)에 풀린다. 계속되면 I-12(접근 제한) |
| KV 쓰기 오류(`[kv] 쓰기 실패`) | 하루 1,000번 초과 등. 메모리 캐시로 계속 동작하므로 급하지 않다. 반복되면 `fresh=1` 남용 여부 확인 |

### 8.6 브랜치, 미리보기, 되돌리기 (브랜치 운영 2026-12-15 추가)

`main`에 push하면 바로 배포되므로 바뀔 때마다 릴리즈하지 않는다. 작업은 `k-iradio-next`에 모으고, 릴리즈할 때 `main`에 합친다. `k-iradio-next`는 linux-next처럼 다음 릴리즈 후보(RC)를 모으는 개발 브랜치다.

| 무엇을 | 어떻게 |
|---|---|
| 평소 작업 | `k-iradio-next`에 커밋한다. `main`에는 직접 커밋하지 않는다. 사용자에게 보이는 변경은 `CHANGELOG.md` 맨 위 "다음 릴리즈" 항목에 적는다 |
| 확인 | `k-iradio-next`를 push하면 미리보기 주소에 RC가 올라간다(아래) |
| 릴리즈 | 버전을 정해 `package.json`과 CHANGELOG 제목에 적고 커밋한 뒤 `main`에 합쳐 push한다(아래 명령). CHANGELOG의 날짜는 `main`에 push한 날이다 |
| 급한 수정 | 채널 주소가 바뀐 것처럼 기다릴 수 없는 것은 `main`에 바로 넣는다. 점검 이슈의 `@claude` 수정 브랜치도 `main`에서 나온다. 넣은 뒤 `main`을 `k-iradio-next`에 합친다 |

**버전 규칙**(2026-12-31 운영자 결정, 04 ADR-42): `연.월.순번`. 순번은 그 달의 몇 번째 배포인지이고 1부터 시작해 달이 바뀌면 다시 1이다. 월 앞에 0을 붙이지 않는다(`27.1.1`, `package.json`이 앞자리 0을 허용하지 않는다). 급한 수정도 배포이므로 순번을 올린다. 2026-12-28까지의 배포는 번호 없이 날짜로 둔다.

```bash
# 릴리즈 (예: 27.1.1)
npm version 27.1.1 --no-git-tag-version   # package.json, package-lock.json
# CHANGELOG.md의 "## 다음 배포"를 "## 27.1.1 (2027-01-05)"로 바꾼다(버전과 push하는 날짜)
npm run build                             # 정보 창에 버전을 넣는다. "배포 전 버전"이면 두 번호가 다른 것
git commit -am "27.1.1 릴리즈"
git tag v27.1.1
git switch main
git merge --ff-only k-iradio-next   # main에 급한 수정이 있어 실패하면 --ff-only 없이 merge
git push origin main v27.1.1
git switch k-iradio-next

# 급한 수정 뒤 next 맞추기
git switch k-iradio-next
git merge main
```

- **미리보기**: `main`이 아닌 브랜치를 push하면 `{미리보기 이름}-k-iradio.{서브도메인}.workers.dev` 주소가 생긴다(`wrangler.jsonc`의 `preview_urls: true`. 첫 배포 때는 이 값이 없어 꺼져 있었다). 미리보기 주소도 **누구나 열 수 있다**(검색엔진 색인은 안 됨). 같은 `wrangler.jsonc`로 올라가므로 KV와 무료 요금제 한도(§8.7)를 본 사이트와 함께 쓴다.
- **되돌리기**: 대시보드 Worker → **Deployments**에서 이전 버전을 골라 롤백한다. 코드도 되돌리려면 `git revert {커밋}` 후 push한다.

### 8.7 무료 요금제 한도 (2026-12 기준)

| 항목 | 한도 | 이 앱 |
|---|---|---|
| Worker 요청 | 하루 10만 건(UTC 0시 = KST 09:00에 초기화). 넘어도 요금은 나가지 않고 API가 멈춘다 | `/api/*`만. 정적 파일은 무료·무제한. 배포에서는 페이지를 열 때 1건 + 채널을 고를 때 1건 + 방송 정보 채널을 들을 때 1시간에 2~3건 정도 + "지금 곡 보기"를 누를 때 1건(같은 채널 10초에 한 번까지, §8.8) |
| CPU 시간 | 요청당 10ms(방송사 응답을 기다리는 시간은 포함 안 됨) | 대부분 1ms 안팎. CBS 편성표 첫 해석만 수 ms(R-15) |
| 외부 요청 | 요청당 50개 | 최대 5개 안팎(MBC 보이는 라디오: 편성·주소 API, HTTP 재시도, 영상 확인) |
| KV | 읽기 하루 10만, 쓰기 하루 1,000 | 쓰기 설계상 최대 약 260번(06 §7) |
| Workers Logs | 하루 0.5GB, 7일 보관 | 오류·경고만 남김 |

### 8.8 기능 스위치 (2026-12-10 추가)

C의 `#ifdef`처럼 실행 환경마다 기능을 켜고 끈다(04 ADR-15). 값은 `on`(기본) 또는 `off`(`false`, `0`도 끔).

| 스위치 | 기능 | 로컬 Node(`npm start`) | 로컬 Worker(`npm run cf:dev`) | Cloudflare 배포 |
|---|---|---|---|---|
| `FEATURE_NOW_PLAYING` | 지금 프로그램 이름(재생 시작과 프로그램이 끝날 때 요청, 1시간에 2~3건) | 켬(환경 변수로 끔) | 켬(`wrangler.jsonc`) | 켬(`wrangler.jsonc`, 2026-12-14부터) |
| `FEATURE_SONG_INFO` | 지금 나오는 곡(13개 채널, "지금 곡 보기"를 누를 때 `/api/song` 1건, 04 ADR-33). `FEATURE_NOW_PLAYING`이 꺼지면 함께 꺼짐 | 켬(환경 변수로 끔) | 켬(`wrangler.jsonc`) | 켬(`wrangler.jsonc`, 2026-12-22부터. 그 전 끔) |

- **배포에서 켜고 끄기**: `wrangler.jsonc`의 `"vars": { "FEATURE_NOW_PLAYING": "on", "FEATURE_SONG_INFO": "on" }`에서 값을 바꿔 push한다. 하루 한도(11 R-16)에 가까워지면 `FEATURE_SONG_INFO`를 `off`로 바꿔 버튼을 없앤다. 대시보드(Settings → Variables and secrets)에서 바꾼 값은 다음 배포 때 이 파일 값으로 돌아간다.
- **로컬 Worker에서만 바꿔 보기**: 프로젝트 폴더에 `.dev.vars` 파일을 만들고 `FEATURE_SONG_INFO=off`처럼 적은 뒤 `npm run cf:dev`(이 파일은 커밋되지 않는다).
- **지금 값 확인**:

  ```bash
  curl -s $APP/api/stations | jq .features        # {"nowPlaying": true, "song": true}
  ```

- `FEATURE_NOW_PLAYING`이 꺼져 있으면 화면은 방송 정보를 묻지 않고, 직접 `/api/nowplaying/{id}`를 불러도 방송사에 묻지 않고 404를 준다.
- `FEATURE_SONG_INFO`가 꺼져 있으면 `/api/stations`의 `hasSong`이 모두 `false`라 "지금 곡 보기" 아이콘이 없고, 직접 `/api/song/{id}`를 불러도 방송사에 묻지 않고 404를 준다.

### 8.9 자체 도메인 (2026-12-11 추가)

주소는 `https://k-iradio.dhal.kr`이다. 도메인 `dhal.kr`은 가비아에서 등록했고(만료 2027-12-11), DNS는 Cloudflare가 맡는다(04 ADR-18). 메뉴 이름은 2026-12 기준이다.

처음 한 번:

1. **Cloudflare에 도메인 추가**: 대시보드 → **Add a domain** → `dhal.kr` → **Free** 요금제. **Review your DNS records** 화면(0 records)에서는 레코드를 추가하지 않고 **Continue to activation**을 누른다. www·루트 레코드가 필요하다는 안내는 무시한다(`k-iradio` 레코드는 배포 때 자동으로 생긴다). 다음 화면에 나오는 네임서버 2개(`…ns.cloudflare.com`)를 적어 둔다.
2. **가비아에서 네임서버 변경**: My가비아 → 도메인 → `dhal.kr` 관리 → 네임서버 설정에서 1차·2차를 Cloudflare 네임서버 2개로 바꾸고 적용한다(본인 인증을 요구할 수 있다). 가비아에서 DNSSEC을 켰다면 먼저 끈다(등록 시점에는 미서명).
3. **반영 확인**: `dig +short NS dhal.kr`에 Cloudflare 네임서버가 나오고, Cloudflare의 도메인 화면이 **Active**가 되면 끝이다(몇 분에서 하루). 도메인 화면의 **Check nameservers**로 확인을 앞당길 수 있다.
4. **Worker 연결**: `wrangler.jsonc`의 `routes`가 든 커밋을 push한다. 배포 때 DNS 레코드와 인증서가 만들어지고, Worker → Settings → **Domains & Routes**에 `k-iradio.dhal.kr`이 Custom domain으로 보인다. 도메인이 Active가 되기 전에 push하면 배포가 실패할 수 있다(그 전 배포는 그대로 유지된다).

확인(10 TC-CF-11):

```bash
curl -sI https://k-iradio.dhal.kr | head -1     # HTTP/2 200
npm run check:api -- https://k-iradio.dhal.kr
```

- 정기 점검 봇도 이 주소를 `Origin`으로 써서 CORS를 확인한다(`stream-check.yml`의 `ORIGIN`).
- **갱신**: 가비아에서 자동 연장을 켜 둔다. 만료되면 자체 주소만 끊기고 workers.dev 주소는 그대로 열린다(11 R-22).

## 9. 정기 점검 봇 (GitHub Actions, 2026-12-10 추가)

### 9.1 동작

| 항목 | 내용 |
|---|---|
| 어디서 | 집 NAS를 거쳐 한국 IP로(Tailscale, §9.4). 설정이 없거나 경유에 실패하면 GitHub 서버(미국) |
| 언제 | 매일 06:17(한국 시간). GitHub 저장소 → Actions → "스트림 점검" → **Run workflow**로 바로 돌릴 수도 있다 |
| 무엇을 | `node scripts/check-streams.js --retry --json …`로 전체 채널 점검: 191개 채널, 보이는 라디오 영상 포함 202건(2026-12-15, 약 1분). Node로 시간 초과가 나면 curl, 그래도 안 되면 Chrome(GitHub 서버에 설치돼 있음)으로 받는다(11 ISS-02). CORS는 실제 사이트 주소(`ORIGIN=https://k-iradio.dhal.kr`) 기준 |
| 알림 | 이슈 하나("스트림 점검 현황", 라벨 `stream-check`)에 지난번과 **달라진 것**만 댓글로 남긴다. 새로 실패하면 저장소 주인을 호출(@)해 GitHub 앱·메일로 알림이 간다. 복구는 호출 없이 댓글만. 달라진 것이 없으면 본문의 현황 표만 바꾼다 |
| 이슈를 닫으면 | 다음에 새 실패가 생길 때 봇이 다시 연다 |
| 처음 한 번 | 기준만 정한다(지금 실패 목록을 기준으로 두고 알리지 않음) |
| 비용 | 공개 저장소라 GitHub Actions 실행 비용 없음 |
| 파일 | `.github/workflows/stream-check.yml`, `scripts/check-report.js`(비교·이슈 갱신) |

- **점검 서버는 미국에 있다**(한국 경유 §9.4를 설정하지 않았을 때). KBS 지역국처럼 해외 접속을 막는 채널은 늘 실패로 나온다. 그래서 실패 목록 전체가 아니라 달라진 것만 알린다. 이슈의 "지금 실패" 표에 있다고 한국에서 안 들리는 것은 아니다.
- **60일 규칙**: 공개 저장소에 60일 동안 커밋 등 활동이 없으면 GitHub가 정기 실행을 멈추고 메일로 알린다. Actions 탭에서 다시 켠다.
- 비교 로직만 로컬에서 시험하기:

  ```bash
  npm run check -- --retry --json r.json
  node scripts/check-report.js r.json --state state.json   # 이슈 대신 파일로 비교, 본문·댓글을 출력
  ```

### 9.2 Claude 연결 (처음 한 번)

이슈에 `@claude …` 댓글을 쓰면 Claude가 조사하고 수정 브랜치를 만든다(`.github/workflows/claude.yml`). 연결 전에는 그 댓글에 반응하지 않는다(실행이 실패로 끝난다).

1. **Claude GitHub 앱 설치**: https://github.com/apps/claude → Install → `k-iradio` 저장소만 고른다.
2. **토큰 만들기**: 이 PC 터미널에서 `claude setup-token`을 실행하고, 브라우저 로그인 뒤 출력되는 토큰을 복사한다(유효 기간 약 1년). 그 Claude 계정의 구독 사용량을 쓴다. 회사 계정이라면 개인 저장소에 써도 되는지 먼저 확인한다. 대신 Anthropic API 키를 쓰려면 비밀 값 이름을 `ANTHROPIC_API_KEY`로 하고 `claude.yml`의 `claude_code_oauth_token` 줄을 `anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}`로 바꾼다(사용한 만큼 과금).
3. **비밀 값 등록**: GitHub 저장소 → Settings → Secrets and variables → Actions → New repository secret → 이름 `CLAUDE_CODE_OAUTH_TOKEN`, 값은 2의 토큰.
4. **확인**: 점검 이슈에 `@claude 지금 실패 목록을 요약해 줘`라고 댓글을 쓰고, Actions 탭에서 "Claude" 실행이 도는지 본다.

### 9.3 Claude에 맡기기

- 예: `@claude 새로 실패한 KBS 1FM의 원인을 찾아 고쳐 줘`
- Claude는 브랜치에 커밋하고 댓글로 결과와 PR 링크를 남긴다. **병합은 직접 한다**(main에 올리면 바로 배포된다).
- 저장소 주인의 댓글에만 반응한다(공개 저장소라 다른 사람의 댓글로 실행되지 않게 `if`로 막음). 이슈 본문이나 봇 댓글로는 시작하지 않는다.
- Claude 실행 환경도 미국 서버라, 해외 접속을 막는 채널은 거기서 확인할 수 없다. 그런 수정은 병합 전에 로컬(`npm run check -- {id}`)에서 확인한다.

### 9.4 한국 경유: 집 NAS를 Tailscale 출구로 (2026-12-11 추가)

GitHub 서버(미국) 대신 집 인터넷(한국 IP)으로 점검해, 해외 접속을 막는 채널(KBS 지역국 등)도 실제로 확인한다(04 ADR-19).

```
GitHub Actions 서버 ──Tailscale(임시 기기 tag:ci)──▶ 집 Synology NAS(출구 노드) ──▶ 방송사
```

- 저장소 Secrets에 `TS_*` 값이 없으면 지금처럼 미국에서 점검한다.
- 경유에 실패한 날(NAS 꺼짐 등)은 미국에서 점검하되 **비교하지 않는다**. 첫날만 저장소 주인을 호출해 알리고, 이슈 본문 맨 위에 경고를 둔다. 다시 되면 "집 NAS 경유가 다시 됩니다" 댓글.
- 점검 위치가 바뀌면(미국 → 한국) 실패 목록이 크게 달라지므로 기준을 다시 정하고, 한국 기준 실패 목록을 댓글로 남긴다.

처음 한 번(메뉴 이름은 2026-12 기준, 출처: Tailscale 문서 kb/1131·kb/1276·exit-nodes):

**A. Tailscale 가입**: https://login.tailscale.com/start (개인 무료).

**B. NAS에 설치하고 출구 노드로**
1. 제어판 → 정보 센터에서 CPU 종류를 보고, https://pkgs.tailscale.com/stable/#spks 에서 DSM 7용 SPK를 받는다(Tailscale 문서에 패키지 센터 판은 더 이상 지원하지 않는다고 나온다).
2. 패키지 센터 → **수동 설치** → 받은 SPK. 설치 후 Tailscale 앱을 열어 로그인한다.
3. 제어판 → **작업 스케줄러** → 생성 → 트리거된 작업 → 사용자 정의 스크립트. 일반 탭: 사용자 `root`, 이벤트 `부트업`. 작업 설정 탭의 스크립트:

   ```sh
   # 출구 노드는 TUN과 IPv4 포워딩이 필요하다(DSM 7은 TUN이 기본으로 막혀 있음).
   # IPv6 포워딩은 켜지 않는다(켜면 NAS의 IPv6 자동 설정이 꺼질 수 있고, 점검은 IPv4로 충분하다).
   /var/packages/Tailscale/target/bin/tailscale configure-host; synosystemctl restart pkgctl-Tailscale.service
   sysctl -w net.ipv4.ip_forward=1
   sleep 15
   /var/packages/Tailscale/target/bin/tailscale set --advertise-exit-node
   ```

   저장한 뒤 목록에서 이 작업을 골라 **실행**한다(또는 NAS 재부팅). Tailscale 패키지를 업데이트한 뒤에도 한 번 실행한다.
4. DSM 방화벽을 쓰면 원본 IP `100.64.0.0/255.192.0.0`을 허용한다(제어판 → 보안 → 방화벽).

**C. Tailscale 관리 콘솔**(https://login.tailscale.com/admin)
1. **Machines** → NAS 줄의 ⋯ → **Edit route settings** → **Use as exit node** 체크.
2. 같은 메뉴 → **Disable key expiry**. 끄지 않으면 기본 180일 뒤 NAS가 로그아웃되어 경유가 끊긴다.
3. NAS의 Tailscale IP(`100.x.y.z`)를 적어 둔다.
4. **Access controls**(정책 파일): `tagOwners`를 넣고, 모두 허용 규칙을 아래 두 줄로 바꾼다. 기본 정책은 모든 기기가 서로 닿을 수 있어서, 점검 서버가 NAS 관리 화면에도 닿게 된다.

   ```json
   {
     "tagOwners": { "tag:ci": ["autogroup:admin"] },
     "grants": [
       // 내 기기끼리는 지금처럼 모두 허용
       { "src": ["autogroup:member"], "dst": ["*"], "ip": ["*"] },
       // 점검 서버(tag:ci)는 출구를 거쳐 인터넷만. NAS·집 내부망에는 닿지 못한다
       { "src": ["tag:ci"], "dst": ["autogroup:internet"], "ip": ["*"] }
     ]
   }
   ```

   (`ssh` 등 다른 항목은 그대로 둬도 된다.)
5. **Settings → Trust credentials** → 새로 만들기(OAuth): 권한 **Keys → Auth Keys: Write**, 태그 `tag:ci`. 나오는 Client ID와 Secret을 복사한다(Secret은 한 번만 보인다).

**D. GitHub 저장소 Secrets**: Settings → Secrets and variables → Actions → **New repository secret**

| 이름 | 값 |
|---|---|
| `TS_OAUTH_CLIENT_ID` | C-5의 Client ID |
| `TS_OAUTH_SECRET` | C-5의 Secret |
| `TS_EXIT_NODE` | C-3의 NAS Tailscale IP |

**E. 확인(10 TC-STR-08)**: Actions → "스트림 점검" → **Run workflow**. 실행 기록의 "점검 위치 확인" 단계에 `점검 위치: KR`, 이슈에 "점검 위치가 미국(GitHub 서버)에서 한국(집 NAS 경유)로 바뀌어 기준을 다시 정했습니다" 댓글이 나오면 된다. 실패 수가 로컬 `npm run check`와 비슷해야 한다.

운영:

| 상황 | 할 일 |
|---|---|
| "집 NAS를 거치지 못했습니다" 알림 | NAS 전원, Tailscale 앱 로그인 상태, Machines에서 NAS가 Connected이고 Exit Node 승인됐는지 본다. 원인을 고치면 Run workflow로 바로 확인 |
| `tailscale/github-action` 단계가 tag 오류 | 정책 파일의 `tagOwners`에 `tag:ci`, Trust credential의 태그가 `tag:ci`인지 |
| "점검 위치"가 KR이 아님(연결은 됨) | NAS의 출구 노드 승인, IP 포워딩(B-3 스크립트 실행 여부), 정책의 `autogroup:internet` 줄 |
| 한국 경유를 끄기 | Secrets의 `TS_OAUTH_CLIENT_ID`를 지운다. 다음 점검부터 미국에서 돌고 기준을 다시 정한다 |

- **보안**: 점검 서버는 임시 기기(tag:ci)로 붙고 작업이 끝나면 자동으로 지워진다. 정책상 인터넷 출구만 쓴다. 실행 기록은 공개라 집 IP가 찍히는 명령(`tailscale status`, `cdn-cgi/trace` 전체 출력 등)을 워크플로에 넣지 않는다. NAS IP도 Secret으로 둬서 기록에 가려진다.
- **트래픽**: 하루 한 번 플레이리스트와 첫 조각만 받으므로 수십 MB 수준이다.

## 10. 검색 노출 (2026-12-11 추가)

페이지에는 검색엔진이 읽을 정보가 들어 있다(04 ADR-20): 제목·설명(`public/index.html`), 대표 주소(canonical), `public/robots.txt`, `public/sitemap.xml`. 2026-12-24부터 채널 페이지 191개(`/ch/{id}`)와 권역 페이지 8개(`/region/{id}`)가 더 있다(04 ADR-38). 이 페이지들과 `sitemap.xml`은 `npm run build`(`scripts/build-pages.js`)가 만들고 배포 때 자동으로 만들어진다. 검색엔진에 사이트를 알리는 등록은 계정이 필요해 사람이 한다.

### 10.1 Google Search Console
1. https://search.google.com/search-console 에서 **속성 추가** → **도메인** 유형에 `dhal.kr` 입력(하위 주소 전체가 포함된다).
2. 화면에 나온 TXT 레코드 값(`google-site-verification=…`)을 복사한다.
3. Cloudflare 대시보드 → `dhal.kr` → **DNS → Records → Add record**: 유형 `TXT`, 이름 `@`, 내용에 붙여넣기 → Save.
4. Search Console로 돌아와 **확인**. 바로 안 되면 몇 분 뒤 다시 누른다.
5. 왼쪽 **Sitemaps**에 `https://k-iradio.dhal.kr/sitemap.xml` 제출.
6. 위쪽 검색창(URL 검사)에 `https://k-iradio.dhal.kr/` → **색인 생성 요청**.
7. 채널·권역 페이지를 처음 배포한 뒤(2026-12-24~): **Sitemaps**에서 `sitemap.xml`을 다시 제출하고(발견된 URL 200), 지역 채널 몇 개(예: `/ch/kbs-1radio-changwon`, `/region/busan`)를 URL 검사 → **색인 생성 요청**. 요청은 하루 몇 개로 제한되므로 나머지는 sitemap에 맡긴다.

### 10.2 네이버 서치어드바이저 (선택)
국내 검색은 네이버 비중이 커서 함께 등록하면 좋다.
1. https://searchadvisor.naver.com → 웹마스터 도구 → 사이트 등록에 `https://k-iradio.dhal.kr`.
2. 소유 확인에서 **HTML 태그** 방식을 고르고, 받은 `<meta name="naver-site-verification" …>` 줄을 `index.html` `<head>`에 넣어 배포한 뒤 **소유확인**(2026-12-14 등록. 이 줄을 지우면 소유 확인이 풀린다).
3. 요청 → 사이트맵 제출에 `https://k-iradio.dhal.kr/sitemap.xml`. 채널·권역 페이지를 처음 배포한 뒤 다시 제출하고, 요청 → **웹 페이지 수집**에 지역 채널 몇 개를 넣는다.

### 10.2.1 Daum 웹마스터도구 (선택)
1. https://webmaster.daum.net → 사이트 등록에 `https://k-iradio.dhal.kr`.
2. 안내대로 소유 확인용 줄을 `public/robots.txt`에 넣어 배포한 뒤 확인한다(이 줄을 지우면 확인이 풀린다).
3. 사이트맵 제출에 `https://k-iradio.dhal.kr/sitemap.xml`.

### 10.3 운영
| 할 일 | 방법 |
|---|---|
| 채널 수·방송사가 크게 바뀜 | `index.html`의 설명(`description`, `og:description`, `og:image:alt`, JSON-LD)에 적힌 채널 수("191개")를 고친다. 채널·권역 페이지와 sitemap은 빌드가 채널 데이터로 다시 만든다. 링크 미리보기 그림과 README 사진은 아래처럼 다시 만든다 |
| 링크 미리보기 그림·README 사진 다시 만들기 | `npm start`를 띄운 뒤 `node scripts/make-screenshots.js`(04 ADR-39). MBC FM4U를 소리 없이 재생해 찍고 `public/og-image.png`, `doc/images/screenshot-pc.png`·`screenshot-mobile.png`를 덮어쓴다. 그때 방송 중인 프로그램 이름이 찍히니 그림을 본다. `npm run build`로 `og:image` 주소의 `?v=` 값을 맞추고 `index.html`과 함께 커밋한다 |
| 링크 미리보기 그림을 바꾼 뒤 | 배포한 뒤에 한다. 그림 주소는 빌드가 바꾸지만 카카오톡·페이스북은 페이지 정보도 캐시한다. 카카오 공유 디버거(https://developers.kakao.com/tool/debugger/sharing)에 주소를 넣고 캐시 초기화, 페이스북 공유 디버거(https://developers.facebook.com/tools/debug/)에서 다시 가져오기 |
| 채널을 더하거나 빼거나 `index.html`을 고침 | `npm run build`를 돌리고 바뀐 `index.html`(첫 목록)·`sitemap.xml`을 함께 커밋한다 |
| 채널 페이지 중복 판정 | 배포 2~3주 뒤 Search Console **페이지**에서 채널 페이지가 "중복"(Google이 다른 표준 페이지를 선택함 등)으로 많이 빠지면 채널 페이지에 소개 칸을 더한다(04 ADR-38 대안 가) |
| 노출 확인 | Search Console의 **실적**(검색어별 노출·클릭), **페이지**(색인 여부) |
| robots.txt | Cloudflare가 자체 안내문(content signals)을 앞에 붙여 내보낸다. 우리 규칙과 `Sitemap:` 줄은 그 뒤에 그대로 있다 |

- 색인까지 며칠~몇 주 걸린다. `k-iradio`처럼 이름으로는 금방 나오지만, "한국 인터넷 라디오" 같은 일반 검색어 순위는 경쟁 사이트와 외부 링크에 달려 있다.
