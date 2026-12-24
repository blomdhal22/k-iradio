# 05. API 명세서

> 문서 번호 DOC-05 · 버전 1.0 · 작성일 2026-12-09

기본 주소: `http://localhost:3000`(Node 서버), `https://k-iradio.dhal.kr`(Cloudflare Worker. `k-iradio.{서브도메인}.workers.dev`도 같다).
두 곳의 API는 같은 코드(`src/api.js`)라 동작이 같다. 다른 점은 §2의 IP별 `fresh=1` 제한과 §4·§5의 정적 파일 제공 방식뿐이다.
모든 API 응답은 `application/json; charset=utf-8`이고 `cache-control: no-store`다.
`GET`과 `HEAD`만 받는다. 그 외 메서드는 `405`와 `allow: GET, HEAD` 헤더를 돌려준다.
`/api/`로 시작하지만 없는 경로는 404 `{ "error": "없는 API입니다." }`다.

## 1. 채널 목록

```
GET /api/stations
```

권역과 채널 목록을 돌려준다. **스트림 주소는 들어 있지 않다.**

### 응답 200

```json
{
  "regions": [
    { "id": "seoul", "name": "수도권" },
    { "id": "busan", "name": "부산·울산·경남" }
  ],
  "stations": [
    {
      "id": "kbs-1fm",
      "name": "KBS 1FM",
      "desc": "클래식FM",
      "freq": [{ "band": "FM", "value": "93.1", "area": "서울" }],
      "group": "KBS",
      "regions": ["seoul"],
      "hasBora": true,
      "video": false,
      "hasNowPlaying": true,
      "hasSong": false,
      "httpOnly": false,
      "home": { "url": "https://...", "label": "KBS 1FM 홈페이지" },
      "timetable": { "url": "https://...", "label": "KBS 1FM 편성표" }
    },
    {
      "id": "ebs-fm",
      "name": "EBS FM",
      "desc": "어학·교육·교양",
      "group": "EBS",
      "regions": ["*"],
      "hasBora": true,
      "video": false,
      "hasNowPlaying": true,
      "hasSong": false,
      "httpOnly": false
    }
  ],
  "features": { "nowPlaying": true, "song": true }
}
```

| 필드 | 형식 | 설명 |
|---|---|---|
| `regions[].id` | string | 권역 id. 탭 순서대로 정렬 |
| `regions[].name` | string | 화면에 보이는 권역 이름 |
| `stations[].id` | string | 채널 고유 id. 주소 API에 쓴다 |
| `stations[].name` | string | 화면에 보이는 채널 이름 |
| `stations[].desc` | string(선택) | 이름 아래 작게 보이는 설명(예: `클래식FM`). 없는 채널은 필드가 빠진다 |
| `stations[].freq` | object[](선택) | 송출 주파수 `{ band: "FM" \| "AM", value, area, region? }`. `value`는 문자열(FM MHz, AM kHz), 첫 항목이 대표(06 §2 주파수). `region`은 전국 채널만 있고, 화면은 고른 권역 것만 보인다. 인터넷 전용 채널 등 없는 채널은 필드가 빠진다 |
| `stations[].group` | string | 방송사 그룹. 목록에서 묶는 단위 |
| `stations[].regions` | string[] | 표시할 권역 id. `["*"]`는 모든 권역 |
| `stations[].hasBora` | boolean | 보이는 라디오 지원 여부 |
| `stations[].video` | boolean | 기본 소스가 영상 스트림인지 여부 |
| `stations[].hasNowPlaying` | boolean | 지금 프로그램 정보를 주는 채널인지 여부(§3). 방송 정보를 끈 서버(`FEATURE_NOW_PLAYING=off`)에서는 모두 `false`라 화면이 묻지 않는다 |
| `stations[].hasSong` | boolean | 지금 나오는 곡을 주는 채널인지 여부(§3.1, 13개). 화면은 이 채널에서만 "지금 곡 보기" 아이콘을 누를 수 있게 한다. 곡 정보를 끈 서버(`FEATURE_SONG_INFO=off`)에서는 모두 `false` |
| `stations[].httpOnly` | boolean | 방송사가 `http://` 주소만 주는 채널(18개). HTTPS 페이지에서는 브라우저가 막으므로 화면이 새 탭에서 `/api/listen/{id}`를 연다(§2.1, 07 §4) |
| `stations[].home` | object(선택) | `{ url, label }`. 그 채널의 공식 페이지 주소와 툴팁 이름(06 §2). 화면은 재생 영역에 지구본 링크로 보인다(07 §2). 찾지 못한 채널은 필드가 빠진다 |
| `stations[].timetable` | object(선택) | `{ url, label }`. 그 채널의 라디오 편성표 페이지와 툴팁 이름(06 §2). 있으면 지구본 링크가 `home` 대신 연다. 없는 채널은 필드가 빠진다 |
| `features.nowPlaying` | boolean | 이 서버에서 방송 정보(§3)가 켜져 있는지. 기능 스위치 `FEATURE_NOW_PLAYING`(04 ADR-15). 로컬 Node 기본 `true`, Cloudflare 배포 `true`(2026-12-14부터) |
| `features.song` | boolean | 곡 정보(§3.1)가 켜져 있는지. 기능 스위치 `FEATURE_SONG_INFO`(04 ADR-21·ADR-33). 로컬 Node 기본 `true`, Cloudflare 배포 `true`(2026-12-22부터, 그 전 `false`) |

## 2. 스트림 주소

```
GET /api/stream/{id}[?bora=1][&fresh=1]
```

채널의 실제 스트림 주소를 돌려준다.

| 매개변수 | 위치 | 설명 |
|---|---|---|
| `id` | 경로 | 채널 id. `[A-Za-z0-9_-]+` 형식만 받는다 |
| `bora` | 쿼리 | `1`이면 보이는 라디오(영상) 주소 |
| `fresh` | 쿼리 | `1`이면 캐시를 건너뛰고 새로 발급. 재생 실패 후 재시도할 때 쓴다. 남용 방지 제한이 있다(아래 동작 규칙) |

### 응답

| 상태 | 본문 | 경우 |
|---|---|---|
| 200 | `{ "url": "https://..." }` | 성공 |
| 400 | `{ "error": "보이는 라디오를 지원하지 않는 채널입니다." }` | `bora=1`인데 채널이 지원하지 않음 |
| 404 | `{ "error": "없는 채널입니다." }` | 없는 id |
| 502 | `{ "error": "스트림 주소를 가져오지 못했습니다." }`. KBS 채널이면 `"direct": { "kbs": "10_24", "index": 0 }`가 더 붙는다 | 방송사 API 오류, 타임아웃, 응답이 URL 형식이 아님 |
| 503 | `{ "error": "지금은 보이는 라디오 방송 시간이 아닙니다", "offAir": true }` | 영상(`bora=1` 또는 영상 채널)이 지금 나오지 않음. 고장이 아니므로 로그를 남기지 않는다 |

### 동작 규칙

- 고정 주소 채널은 데이터의 주소를 그대로 돌려준다(캐시 안 함).
- 해석기 채널의 라디오 주소는 `{id}:radio` 키로 캐시한다. 보관 시간은 주소에 적힌 만료 시각의 절반(최대 12시간)이고, 만료 시각을 읽을 수 없는 토큰은 30분, 부산MBC는 캐시하지 않는다(06 §7).
- 영상 주소(`bora=1`, `video: true` 채널)는 주소를 받은 뒤 그 주소를 한 번 요청해 보고, 4xx·5xx이면 503(`offAir`)으로 답한다. 영상은 프로그램에 따라 켜지고 꺼지기 때문이다. 확인 결과(주소 또는 "영상 없음")는 **30초** 재사용한다(2026-12-10부터. 그 전에는 캐시하지 않았다).
- `fresh=1` 제한(2026-12-10, 04 ADR-12):
  - 라디오 주소: 캐시에 있는 주소를 받은 지 **1분이 안 됐으면** `fresh=1`이어도 그 주소를 준다.
  - Cloudflare Worker는 여기에 더해 **IP마다 1분에 10번**까지만 `fresh=1`을 받아 준다. 넘으면 오류 없이 보관된 주소를 준다(영상은 30초 캐시를 그대로 쓴다).
  - 제한에 걸려도 응답 형식은 같다(200 `{ url }`).
- 해석기 채널의 주소는 Node 서버는 메모리에, Worker는 isolate 메모리와 KV에 둔다(06 §7).
- 502일 때 서버 콘솔에 `[stream] {id} (bora): {원인}`을 남긴다.
- KBS 해석기 채널이 502이면 `direct`에 KBS 채널 코드(`kbs`)와 `channel_item` 번호(`index`)를 넣는다. 화면은 `https://cfpwwwapi.kbs.co.kr/api/v1/landing/live/channel_code/{kbs}`를 직접 불러 `channel_item[index].service_url`을 쓴다. 배포된 Worker가 해외 데이터센터에서 돌면 KBS 지역국 주소를 받지 못하기 때문이다(2026-12-10, 04 ADR-14, 11 ISS-14).

### 예시

```bash
$ curl -s localhost:3000/api/stream/kbs-1fm
{"url":"https://1fm.gscdn.kbs.co.kr/1fm_192_2.m3u8?Policy=...&Signature=...&Key-Pair-Id=..."}

$ curl -s localhost:3000/api/stream/mbc-fm4u-busan
{"url":"https://brook.bsmbc.com/live/BusanMBC_FM_onairstream.sjhsqp/playlist.m3u8"}

$ curl -s "localhost:3000/api/stream/kbs-2fm?bora=1"
{"url":"https://2fm-bora.gscdn.kbs.co.kr/2fm-bora-01/2fm-bora-01_hd.m3u8?Policy=..."}

$ curl -s "localhost:3000/api/stream/cbs-sfm?bora=1"     # 영상이 없는 프로그램 시간
{"error":"지금 프로그램(송인찬의 어떤가요)은 보이는 라디오가 없습니다","offAir":true}

$ curl -s "localhost:3000/api/stream/ytn?bora=1"
{"error":"보이는 라디오를 지원하지 않는 채널입니다."}
```

## 2.1 새 탭에서 열기

```
GET /api/listen/{id}
```

스트림 주소로 바로 넘긴다(302). HTTPS 페이지가 http:// 전용 채널을 새 탭에서 열 때 쓴다(04 ADR-11). 주소를 정하는 규칙은 §2의 일반 라디오와 같다(캐시 포함).

| 상태 | 본문 | 경우 |
|---|---|---|
| 302 | 없음. `Location: {스트림 주소}` | 성공 |
| 404 | `없는 채널입니다.`(text/plain) | 없는 id |
| 502 | `스트림 주소를 가져오지 못했습니다.`(text/plain) | 해석기 실패. 콘솔에 `[listen] {id}: {원인}` |
| 503 | 영상이 없다는 문구(text/plain) | 영상 채널인데 지금 영상이 나오지 않음 |

```
$ curl -sI localhost:3000/api/listen/febc-seoul | grep -i location
location: http://mlive2.febc.net:1935/live/seoulfm/playlist.m3u8
```

## 3. 지금 프로그램

```
GET /api/nowplaying/{id}
```

### 응답

| 상태 | 본문 | 경우 |
|---|---|---|
| 200 | `{ "program": { "title", "host", "start", "end", "secondsLeft" } \| null, "bora": boolean \| null }` | 성공. 정보가 없는 채널은 모두 `null`. 곡은 §3.1(2026-12-22까지는 `song`도 있었다) |
| 404 | `{ "error": "없는 채널입니다." }` | 없는 id |
| 404 | `{ "error": "이 서버는 방송 정보를 제공하지 않습니다." }` | 방송 정보를 끈 서버(`FEATURE_NOW_PLAYING=off`, Cloudflare 배포). 방송사에 묻지 않는다 |
| 502 | `{ "error": "방송 정보를 가져오지 못했습니다." }` | 방송사 API 오류. 서버 콘솔에 `[nowplaying] {id}: {원인}` |

- `host`는 진행자(모르면 `null`), `start`·`end`는 `HH:MM`(KST).
- `secondsLeft`는 프로그램이 끝날 때까지 남은 초(서버 시계 기준). 이미 끝났으면 `0`, 끝 시각을 모르면 `null`. 자정을 넘기는 프로그램(`23:00`~`01:00`, 끝 `25:00`)도 계산한다.
- `bora`는 보이는 라디오가 지금 나오는지(`true`·`false`). 보이는 라디오가 없는 채널이거나 확인하지 못하면 `null`. 확인은 `/api/stream/{id}?bora=1`과 같고 결과를 30초 함께 쓴다(04 ADR-22).
- 방송사 응답은 짧게 캐시한다(프로그램 60초, MBC 주간 편성표 1시간, CBS 편성표는 하루). 화면은 재생을 시작할 때와 `secondsLeft` + 5초 뒤(프로그램이 바뀔 때) 다시 묻는다(07 §4, 04 ADR-21).

```
$ curl -s localhost:3000/api/nowplaying/mbc-sfm
{"program":{"title":"손태진의 트로트라디오","host":null,"start":"14:20","end":"16:00","secondsLeft":3540},"bora":false}

$ curl -s localhost:3000/api/nowplaying/ytn
{"program":null,"bora":null}
```

## 3.1 지금 나오는 곡

```
GET /api/song/{id}
```

"지금 곡 보기" 아이콘을 누를 때만 부른다(04 ADR-33). 곡 정보를 주는 채널은 13개다(`hasSong`, 06 §10.1).

### 응답

| 상태 | 본문 | 경우 |
|---|---|---|
| 200 | `{ "song": "제목 - 가수" }` | 지금 곡이 있음 |
| 200 | `{ "song": null }` | 지금 곡이 없음(말·광고 시간, 끝난 지 오래된 곡) |
| 404 | `{ "error": "이 서버는 곡 정보를 제공하지 않습니다." }` | 곡 정보를 끈 서버(`FEATURE_SONG_INFO=off` 또는 `FEATURE_NOW_PLAYING=off`). 채널을 찾기 전에 답하고 방송사에 묻지 않는다 |
| 404 | `{ "error": "없는 채널입니다." }` | 없는 id |
| 404 | `{ "error": "이 채널은 곡 정보를 제공하지 않습니다." }` | `hasSong`이 아닌 채널. 방송사에 묻지 않는다 |
| 502 | `{ "error": "곡 정보를 가져오지 못했습니다." }` | 방송사 API 오류. 서버 콘솔에 `[song] {id}: {원인}` |

- 판정 순서: 스위치 → 채널 → `hasSong` → 방송사.
- 방송사 곡 응답은 10초 캐시한다(KBS 지금 프로그램 코드는 §3과 같은 60초 캐시를 함께 쓴다). 지금 곡인지의 규칙은 06 §10.1.
- `public/robots.txt`에서 `/api/nowplaying`처럼 수집 제외한다.

```
$ curl -s localhost:3000/api/song/sbs-gorealra
{"song":"NEVER EVER - ALL SAINTS"}
$ curl -s localhost:3000/api/song/kbs-1fm
{"error":"이 채널은 곡 정보를 제공하지 않습니다."}
```

## 4. hls.js 제공

```
GET /vendor/hls.min.js
```

Node 서버는 `node_modules/hls.js/dist/hls.min.js`를 `text/javascript`로 돌려준다. `npm install`을 하지 않았으면 404다.
Cloudflare에서는 `npm run build`가 복사해 둔 `public/vendor/hls.min.js`를 정적 파일로 준다(소스맵 `hls.min.js.map`, 라이선스 `hls.js-LICENSE.txt`도 함께).

## 5. 정적 파일

```
GET /{경로}
```

| 요청 | 결과 |
|---|---|
| `/` | `public/index.html` |
| `/ch/{id}`, `/region/{id}` | `public/ch/{id}.html`, `public/region/{id}.html`(`npm run build`가 만듦, 04 ADR-38). 확장자 없는 경로는 `.html`을 붙여 찾는다 |
| `/sitemap.xml` | `npm run build`가 만든 200개 주소(첫 화면, 권역 8, 채널 191) |
| `public/` 안의 파일 | 200, 확장자별 MIME(`.html`, `.js`, `.css`, `.svg`, `.png`, `.ico`, `.json`), `cache-control: no-cache` |
| 없는 파일 | 404 `Not Found` |
| `public/` 밖을 가리키는 경로(예: `/..%2fserver.js`) | 403 |
| 잘못된 퍼센트 인코딩 | 400 |

위 표는 Node 서버 기준이다. Cloudflare에서는 정적 파일을 Cloudflare가 직접 준다(Worker를 거치지 않음). MIME과 캐시 헤더(`ETag` 기반 재검증)는 Cloudflare가 정하고, 없는 파일은 Worker로 넘어와 404 `Not Found`가 된다. 확장자 없는 주소는 `.html` 파일을 주고, `.html`이나 끝 `/`를 붙인 주소는 붙이지 않은 주소로 넘긴다(307, `html_handling` 기본값).
