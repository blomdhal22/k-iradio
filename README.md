# k-iradio · 한국 인터넷 라디오

KBS·MBC·SBS·EBS·CBS·TBN과 지역 민방·종교방송까지 전국 9개 권역 191개 라디오 채널을 설치·로그인 없이 브라우저에서 바로 듣는 무료 웹 라디오입니다.

**바로 듣기: https://k-iradio.dhal.kr**

<p>
  <img src="doc/images/screenshot-pc.png" alt="PC 화면: 수도권 채널 목록과 재생 중인 MBC FM4U(라이트·파랑)" width="640">
  <img src="doc/images/screenshot-mobile.png" alt="휴대폰 화면: 같은 채널을 재생 중(다크·오렌지)" width="185">
</p>

이 PC에서 Node 서버로 실행하거나, Cloudflare Workers에 배포해 HTTPS 주소로 쓸 수 있습니다.

## 실행

```bash
npm install      # 처음 한 번 (hls.js, wrangler 설치. npm run build로 hls.js 복사와 채널·권역 페이지 생성)
npm start        # http://localhost:3000
```

- `npm run dev`: 파일이 바뀌면 서버를 자동으로 다시 시작합니다.
- `PORT=8080 npm start`: 다른 포트로 실행합니다.
- `HOST=0.0.0.0 npm start`: 같은 네트워크의 다른 기기에서도 접속할 수 있게 합니다. 기본값은 이 PC에서만 접속할 수 있는 127.0.0.1입니다.
  - 시작 메시지에 다른 기기에서 열 주소(`http://192.168.x.x:3000`)가 함께 나옵니다.
  - 방화벽(ufw)을 쓰면 포트를 열어야 합니다: `sudo ufw allow from 192.168.0.0/24 to any port 3000 proto tcp`
- `FEATURE_NOW_PLAYING=off npm start`: 지금 프로그램 이름을 끕니다(기본 켬). 프로그램 이름은 재생을 시작할 때와 프로그램이 끝날 때만 새로 받습니다.
- `FEATURE_SONG_INFO=off npm start`: 곡 정보("지금 곡 보기" 아이콘, 13개 채널)만 끕니다(기본 켬). 아이콘을 누를 때만 방송사에 물어서 Cloudflare 배포에서도 켜 두었습니다(`wrangler.jsonc`의 `vars`, doc/12 §8.8).
- 화면 위 오른쪽(권역 탭 옆)의 버튼에서 라이트 모드·다크 모드·시스템 설정을 고릅니다. 처음에는 시스템 설정이라 기기 설정을 따릅니다.
- 맨 오른쪽 ⋮ 메뉴에서 테마(파랑·오렌지)를 고르고, 페이지 주소를 공유합니다(휴대폰은 공유 창, PC는 주소 복사).
- 같은 ⋮ 메뉴의 "앱 설치"로 홈 화면·작업 표시줄에 앱처럼 둡니다. 설치할 수 있는 브라우저에서 HTTPS나 localhost로 열었을 때만 나옵니다. 아이폰은 "홈 화면에 추가"가 방법을 안내합니다. 삼성 인터넷에서는 Chrome으로 열어 설치하라고 안내합니다.
- ⋮ 메뉴의 "k-iradio 정보"에서 버전과 버전 기록을 봅니다.
- 재생 영역 맨 오른쪽(볼륨 다음) 아이콘으로 재생 영역을 다른 창 위에 뜨는 작은 창으로 띄웁니다. PC의 Chrome·Edge·Firefox에서 HTTPS나 localhost로 열었을 때만 있습니다(다른 기기에서 `http://` 주소로 열면 버튼이 없습니다).

## 채널 점검

```bash
npm run check          # 전체 채널
npm run check -- kbs   # id에 'kbs'가 들어간 채널만
ORIGIN=http://192.168.0.154:3000 npm run check   # 다른 기기에서 접속할 주소 기준으로 CORS 확인
```

각 채널의 스트림 주소를 얻은 뒤, 브라우저처럼 `Origin` 헤더를 붙여 플레이리스트와 첫 세그먼트까지 받아 봅니다. 방송사가 주소를 바꾸면 여기서 `FAIL`로 나오니, `src/stations.js`에서 해당 주소를 고치면 됩니다. `WARN`(중간 인증서 누락)은 Node에서만 거부되는 경우로, 브라우저에서는 보통 재생됩니다.

**매일 자동 점검**: GitHub Actions가 매일 06:17(한국 시간)에 전체 채널을 점검하고(집 NAS를 거쳐 한국 IP로, doc/12 §9.4), 지난번과 달라진 것(새로 실패·복구)을 이슈 "스트림 점검 현황"에 알립니다. 그 이슈에 `@claude 원인을 찾아 고쳐 줘`처럼 댓글을 쓰면 Claude가 조사해 수정 브랜치를 만듭니다(병합은 직접). 설정과 주의점은 doc/12 §9.

실행 중인 서버에 전체 채널의 주소를 물어보려면(특히 배포 후 Cloudflare에서 방송사 API가 되는지):

```bash
npm run check:api                                    # http://localhost:3000
npm run check:api -- https://k-iradio.dhal.kr
```

## Cloudflare 배포

GitHub `main`에 push하면 Cloudflare Workers Builds가 자동으로 배포합니다(처음 연결 방법은 [`doc/12-operations-guide.md` §8](doc/12-operations-guide.md)).

```bash
npm run cf:dev     # 배포와 같은 Worker를 로컬에서 실행: http://127.0.0.1:8787 (계정 불필요)
npm run cf:check   # 배포 설정 검증(실제 배포 안 함)
```

- 정적 파일(`public/`)은 Cloudflare가 바로 주고, `/api/*`만 Worker가 처리합니다. API 코드는 Node 서버와 같은 `src/api.js`입니다.
- HTTPS 주소에서는 방송사가 `http://` 주소만 주는 18개 채널을 페이지 안에서 재생할 수 없습니다(혼합 콘텐츠). 새 탭 아이콘(↗)으로 표시하고, 누르면 새 탭에서 엽니다. 로컬(`npm start`)에서는 모두 페이지 안에서 재생됩니다.

## 문서

요구사항, 설계, 개발 계획, 진행 점검표, 테스트 계획, 운영 가이드는 [`doc/`](doc/README.md)에 있습니다. 배포 날짜별 변경 내역은 [`CHANGELOG.md`](CHANGELOG.md)에 있습니다.

## 구조

| 파일 | 역할 |
|---|---|
| `server.js` | Node 서버. 정적 파일을 주고, `/api/*`는 `src/api.js`에 넘깁니다. |
| `src/api.js` | API(Node·Worker 공통). `/api/stations`는 채널 목록, `/api/stream/:id`는 스트림 URL, `/api/nowplaying/:id`는 지금 프로그램·곡 정보를 돌려주고, `/api/listen/:id`는 스트림 주소로 넘겨줍니다(새 탭용). |
| `src/worker.js`, `wrangler.jsonc` | Cloudflare Worker 입구와 설정. 주소 캐시를 메모리와 KV에 두고, `fresh=1`을 IP마다 1분에 10번으로 제한합니다. |
| `src/stations.js` | 채널 데이터입니다. `source`가 문자열이면 고정 URL이고, 객체면 해석기를 거칩니다. |
| `src/freq.js` | 채널별 송출 주파수입니다. 재생 바의 상태 뒤에 보입니다. |
| `src/resolvers.js` | KBS·MBC·SBS·EBS·AFN의 토큰 URL을 받아 오고, 부산MBC의 날짜코드 URL을 만듭니다. |
| `src/nowplaying.js` | KBS·MBC·SBS·CBS·TBN·FEBC의 지금 프로그램 이름(과 진행자)을, MBC는 방금 나온 곡도 가져옵니다. |
| `src/schedule.js` | 지역 MBC 8곳, 지역민방 7곳, EBS, 지역 CBS, 종교·보도·외국어 방송, 공동체라디오(마포FM)의 편성표를 읽어 지금 프로그램을 찾습니다. 191개 중 153개 채널에 프로그램 이름이 나옵니다. |
| `src/cache.js` | 토큰 URL을 재사용하는 메모리 캐시입니다. 보관 시간은 주소의 만료 시각에 맞춰 최대 12시간입니다(`src/resolvers.js`의 `cacheTtlMs`). `fresh=1`이 와도 받은 지 1분이 안 된 주소는 그대로 줍니다. |
| `public/` | 화면(HTML·CSS·JS)입니다. HLS는 hls.js로, MP3·AAC는 `<audio>`로 바로 재생합니다. |
| `scripts/check-streams.js` | 위의 채널 점검 스크립트입니다. |
| `scripts/check-api.js` | 실행 중인 서버의 주소 API를 전체 채널에 대해 점검합니다. |
| `scripts/build-assets.js` | hls.js를 `public/vendor/`로 복사합니다(Cloudflare 정적 파일용). |
| `scripts/make-screenshots.js` | 위 화면 사진과 링크 미리보기 그림(`public/og-image.png`)을 만듭니다. `npm start`를 띄운 뒤 손으로 돌립니다(Chrome 필요). 화면이 크게 바뀌거나 채널 수가 바뀌면 다시 만듭니다. |
| `scripts/build-pages.js` | 검색용 채널 페이지(`/ch/{id}`)·권역 페이지(`/region/{id}`)와 `sitemap.xml`을 만들고, `index.html`의 첫 채널 목록을 채웁니다. 채널 데이터나 `index.html`을 바꾸면 `npm run build`를 다시 돌립니다. |

## 만든 과정과 출처

- [radio.bsod.kr](https://radio.bsod.kr)을 참고해 AI 코딩 도구(Anthropic Claude Code)로 작성했습니다.
  사람은 요구사항을 정하고 결과를 확인·검토했습니다.
- 채널 구성과 방송사 정보는 원본 저장소
  [BSofDeath/radio.bsod.kr](https://github.com/BSofDeath/radio.bsod.kr)을 참고했습니다.
  - 고정 스트림 주소(112개 중 111개)
  - KBS 지역국 채널 코드 규칙(지역 코드 + 채널 코드)
  - 주소 발급 방식(KBS·MBC·SBS·EBS·AFN API, 부산MBC 날짜코드)
- 원본 저장소에는 라이선스가 없어 코드는 가져오지 않았습니다. 위 정보만 참고했고, 코드와 화면은 새로 작성했습니다.
- 원본에 없는 MBC 보이는 라디오 API, 프로그램·곡 정보 API(KBS·MBC·SBS·CBS·TBN 등 각 방송사 편성 자료), AFN 마운트 이름 등은
  직접 조사했습니다([doc/03-research.md](doc/03-research.md)).
- 이 저장소와 배포 페이지는 radio.bsod.kr 및 각 방송사와 관계가 없습니다.
