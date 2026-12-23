# 10. 테스트 계획서

> 문서 번호 DOC-10 · 버전 1.0 · 작성일 2026-12-09 · 기준 결과 측정일 2026-12-08~09

## 1. 테스트 범위와 방법

| 수준 | 대상 | 방법 | 케이스 |
|---|---|---|---|
| 스트림 점검 | 모든 채널의 실제 스트림 | `npm run check` | TC-STR |
| API 테스트 | 서버 API, 정적 파일, 보안 | curl | TC-API |
| 브라우저 시나리오 | 실제 재생과 화면 동작 | 헤드리스 Chrome 자동 실행(§5.1) | TC-UI |
| Cloudflare | 로컬 Worker(`wrangler dev`)와 배포 설정, 배포 후 확인 | curl, 헤드리스 Chrome, `wrangler deploy --dry-run` | TC-CF |
| 수동 확인 | 자동화하지 않은 화면·환경 항목 | 사람이 직접 확인 | TC-MAN |

방송사 스트림은 시간에 따라 상태가 바뀐다. **스트림 점검 결과는 실행 시점의 스냅숏**이며, 실패가 늘 코드 결함을 뜻하지는 않는다.

## 2. 테스트 환경

| 항목 | 기준 환경 |
|---|---|
| OS | Linux |
| Node.js | v22.22.1 |
| hls.js | 1.7.4 |
| 브라우저 | Google Chrome(헤드리스, `--autoplay-policy=no-user-gesture-required --mute-audio`) |
| 서버 | `npm start`, http://localhost:3000 |
| Worker(로컬) | wrangler 4.172.1(workerd 1.20261207.1). `npm run cf:dev` → http://127.0.0.1:8787. HTTPS 확인은 `npx wrangler dev --local-protocol https --port 8788`(자체 서명 인증서) |
| 네트워크 | 국내 인터넷(일부 방송사는 해외 접속을 막을 수 있음) |

## 3. 스트림 점검 (TC-STR)

### 점검 도구 동작 (`scripts/check-streams.js`)

1. 채널마다 서버와 같은 해석기로 주소를 얻는다(보이는 라디오 소스도 따로 점검).
2. `Origin: http://localhost:3000` 헤더를 붙여 요청하고, 상태 코드와 `Access-Control-Allow-Origin`을 확인한다.
3. HLS면 상위 플레이리스트 → 하위 플레이리스트(최대 3단계) → **첫 조각**까지 받는다. HLS가 아니면 응답 형식이 오디오인지 본다.
4. 8건씩 동시에 실행하고, 요청마다 8초 타임아웃을 둔다.
5. 서버가 중간 인증서를 보내지 않는 경우(`UNABLE_TO_VERIFY_LEAF_SIGNATURE` 등)는 `WARN`으로 따로 센다. 브라우저에서는 재생될 수 있기 때문이다.
6. 실패가 하나라도 있으면 종료 코드가 1이다.

| ID | 관련 | 절차 | 기대 결과 | 기준 결과 |
|---|---|---|---|---|
| TC-STR-01 | FR-16, FR-17, FR-19 | `npm run check` | 실패율 10% 이하, 실패는 모두 원인 기록 | 179건 중 성공 167, 경고 2(제주MBC), 실패 10 → 5.6%, 원인 ISS-01~07. 2026-12-09: 181건 중 성공 166, 경고 2, 영상 없는 시간 3, 실패 10(ISS-01 해결, 새 실패는 11에 미기록). 2026-12-10: 181건 중 성공 169, 경고 2, 영상 없는 시간 3, 실패 7(3.9%, ISS-02~04·06·07. KNN 복구로 ISS-05 해결) |
| TC-STR-02 | FR-19 | `npm run check -- kbs` | id에 `kbs`가 들어간 채널만 점검 | 해당 채널만 점검됨 |
| TC-STR-03 | FR-24 | `npm run check -- febc --retry --json r.json`, 이어서 전체 `--retry --json` | 실패만 20초 뒤 다시 점검, JSON에 채널마다 `key`(`id:radio·bora`)·`status`(ok·warn·off·fail)·`note` | 통과(2026-12-10, 전체 51초, 성공 169·경고 2·영상 없음 3·실패 7) |
| TC-STR-04 | FR-24 | `check-report.js r.json --state s.json`을 세 번: 처음, 한 채널 복구·다른 채널 새로 실패로 바꾼 결과, 같은 결과 다시. 일부 채널만 점검한 결과 넣기 | 처음은 기준만(새 실패 0, 호출 없음). 둘째는 새 실패 1·복구 1 댓글(새 실패만 호출), 실패 시작일 유지. 셋째는 댓글 없음. 일부 점검 결과는 비교하지 않고 종료 코드 2 | 통과(2026-12-10) |
| TC-STR-05 | FR-24 | 흉내 낸 GitHub API(이슈·댓글·라벨)에 네 번 보고: 처음, 바뀜, 같음, 이슈를 닫은 뒤 새 실패 | 라벨 생성, 이슈 1개 생성 후 계속 같은 이슈 갱신, 댓글 3개(기준·변화·변화), 닫힌 이슈는 새 실패 때 다시 열림, 모든 요청에 토큰 | 통과(2026-12-10) |
| TC-STR-06 | FR-24 | push 후 Actions → "스트림 점검" → Run workflow | 실행 성공, 이슈 "스트림 점검 현황"이 생기고 기준 댓글 | 통과(2026-12-10 18:55 수동 실행 → 이슈 #1, 실패 54개를 기준으로 둠. 그중 47개는 한국에서 정상, 7개는 한국에서도 실패(11 ISS-02~07). 12-11 06:17 정기 실행은 돌지 않음, 12-12에 다시 확인) |
| TC-STR-08 | FR-24 | 12 §9.4 설정 후 Run workflow | "점검 위치 확인" 단계에 `KR`, 이슈에 위치 바뀜(미국 → 한국) 댓글과 한국 기준 실패 목록. 실패 수가 로컬 `npm run check`와 비슷함. 실행 기록에 집 IP·NAS IP가 없음 | 통과(2026-12-11 15:36 수동 실행, 커밋 e4065a3. 모든 단계 성공: Tailscale 연결 6초, 위치 확인 7초, 점검 87초. 이슈 #1에 위치 바뀜 댓글, 한국 기준 성공 170·실패 6 = 로컬 점검과 같은 6개(11 ISS-02·03·04·07), KBS 지역국 40개 통과. 워크플로는 나라 코드만 출력하도록 만들었고, 실행 기록 원문은 로그인해야 받을 수 있어 화면에서 확인) |
| TC-STR-09 | FR-24 | `check-report.js`의 비교를 여러 날 흉내: 예전 상태(위치 없음)+미국, 예전 상태+한국, 경유 실패 첫날·이틀째, 한국 복귀와 새 실패, 위치 모름, 예전 상태에서 바로 경유 실패, 처음+한국. 이어서 흉내 낸 GitHub API에 한국·미국·미국·한국 순서로 보고 | 미국은 평소 비교, 한국은 기준 다시(새 실패·복구 0, 실패 시작일 유지, 목록 댓글), 경유 실패는 상태 유지·첫날만 @알림·본문 경고, 복귀는 "다시 됩니다" + 새 실패 알림, 위치 모름은 기준 유지 | 통과(2026-12-11, 12/12. 흉내 GitHub: 이슈 1개, 댓글 3개 = 기준·경유 실패·복귀) |
| TC-STR-10 | FR-24 | `npm run check -- andong`, 같은 명령을 `CURL_BIN=/nonexistent`로(curl이 없는 것처럼) 4번, `npm run check -- ggn`, 전체 `--retry` | 안동MBC는 "curl로 확인", curl이 없으면 "브라우저로 확인"으로 통과. 글로벌광주방송은 원인 칸에 curl·브라우저의 멈춘 단계. 끝난 뒤 Chrome 프로세스·임시 프로필 폴더가 남지 않음 | 통과(2026-12-11: 브라우저 경로 4/4, 남은 것 없음. 전체 114초, 성공 170·실패 4 = 11 ISS-03·04·07). 2026-12-11 정기 점검(GitHub)에서 실패: Chrome 임시 폴더를 지울 때 `ENOTEMPTY`로 점검 도구가 결과 파일을 쓰기 전에 끝남(이 PC에서 재현). 결과를 먼저 쓰고 Chrome을 닫게, 뒷정리 오류는 경고만 남기게 고친 뒤 `CI=true`로 5/5, 전체 점검 → 알림 스크립트 정상. 17:35 정기 점검(집 NAS 경유)에서 끝까지 성공, 안동MBC 2채널 "복구". 17:47 성공 170·실패 4(모두 방송사 쪽) |
| TC-STR-07 | FR-24 | 12 §9.2 연결 후 점검 이슈에 저장소 주인이 `@claude 지금 실패 목록을 요약해 줘` 댓글 | "Claude" 실행이 돌고 이슈에 답 댓글 | 미실시(연결 후) |

## 4. API 테스트 (TC-API)

| ID | 관련 | 절차 | 기대 결과 | 기준 결과 |
|---|---|---|---|---|
| TC-API-01 | FR-01, FR-18 | `curl /api/stations` | 권역 9, 채널 173, `hasBora` 10, `desc` 84(KBS 48, MBC 36), 응답에 스트림 주소 없음 | 통과(2026-12-14 KBS WORLD 2채널 추가 뒤: 173·10·48, 주소 없음. MBC 설명 추가 뒤: desc 84. SBS 정리 뒤: desc 97. EBS 정리 뒤: desc 99, `hasBora` 11. CBS 정리 뒤: desc 118) |
| TC-API-02 | FR-18 | `curl /api/stream/cbs-mfm` | 200, `stations.js`의 고정 주소 | 통과 |
| TC-API-03 | FR-17 | `kbs-1fm`, `mbc-fm4u`, `sbs-powerfm` 주소 요청 | 200, 토큰이 붙은 m3u8 주소 | 통과 |
| TC-API-04 | FR-17 | `curl /api/stream/mbc-fm4u-busan` | 오늘 날짜코드가 들어간 주소 | 통과(2026-12-08 → `sjhsqp`) |
| TC-API-05 | FR-10, NFR-03 | 같은 토큰 채널을 두 번 요청 후 `?fresh=1` 요청 | 두 번째는 즉시 응답, `fresh=1`은 다른 주소 | 통과(두 번째 0.0005초, `fresh=1`로 새 주소) |
| TC-API-06 | FR-15 | `curl "/api/stream/kbs-2fm?bora=1"` | 200, 보이는 라디오 주소 | 통과 |
| TC-API-07 | FR-15 | `curl "/api/stream/ytn?bora=1"` | 400 | 통과 |
| TC-API-08 | FR-18 | `curl /api/stream/nope` | 404 | 통과 |
| TC-API-09 | FR-18 | `/`, `/app.js`, `/style.css`, `/favicon.svg`, `/vendor/hls.min.js`, `/missing.js` | 앞의 5개는 200과 맞는 MIME, 마지막은 404 | 통과 |
| TC-API-10 | NFR-02 | `curl --path-as-is "localhost:3000/..%2fserver.js"` | 403 | 통과 |
| TC-API-11 | NFR-02 | `curl -X POST /api/stations` | 405 | 통과 |
| TC-API-12 | FR-18 | 네트워크를 끊거나 해석기 설정을 잘못 넣고 토큰 채널 요청 | 502, 서버 콘솔에 `[stream]` 로그 | 미실시 |
| TC-API-13 | NFR-02 | 서버 실행 후 `ss -ltn \| grep :3000` | `127.0.0.1:3000`에서만 대기 | 통과 |
| TC-API-14 | FR-15 | 영상 없는 시간에 `curl /api/stream/cbs-sfm?bora=1`, `kbs-1fm?bora=1`, (MBC 영상이 표준FM일 때) `mbc-fm4u?bora=1` | 503 `{"error":"…","offAir":true}`, 서버 로그 없음 | 통과(2026-12-09 14시) |
| TC-API-15 | FR-20 | `curl /api/nowplaying/mbc-sfm`, `kbs-2fm`, `sbs-powerfm`, `cbs-sfm` | 200, `program.title` 있음. MBC는 `song`도 있음(10분 안에 곡이 나갔을 때) | 통과. 2026-12-22부터 `song`은 `/api/song`(TC-API-43) |
| TC-API-16 | FR-20 | `curl /api/nowplaying/ytn` | 200 `{"program":null,"song":null}` | 통과 |
| TC-API-17 | FR-20 | `curl /api/nowplaying/nope` | 404 | 통과 |
| TC-API-19 | FR-10, NFR-08 | 저장소 항목의 받은 시각을 조작해 `kbs-1fm` 요청: ① `fresh` 없음·2분 전 ② `fresh=1`·30초 전 ③ `fresh=1`·2분 전 ④ ③에서 IP 한도 초과 | ① 보관된 주소 ② 보관된 주소(IP 제한 확인 안 함) ③ 새 주소, 저장 1번 ④ 보관된 주소, 저장 없음 | 통과(2026-12-10, `handleApi` 직접 호출) |
| TC-API-20 | NFR-03 | `kbs-2fm?bora=1`을 연달아 두 번 | 두 번째는 영상 확인 없이 즉시 응답(30초 캐시) | 통과(0.085초 → 0.001초) |
| TC-API-21 | FR-18 | `curl /api/nope` | 404 `{"error":"없는 API입니다."}` | 통과(Node·Worker) |
| TC-API-22 | FR-21 | KBS API가 지역국 코드에 빈 응답을 주게 바꿔 놓고 `kbs-1fm-busan`, `kbs-1radio-jeju`, `kbs-1fm`, `mbc-fm4u`, 없는 id 요청 | KBS 지역 2개는 502 + `direct: { kbs, index }`. 나머지는 200·404이고 `direct`가 없음 | 통과(2026-12-10) |
| TC-API-23 | FR-20, NFR-09 | 기능 스위치: `readFeatures` 값 해석, 켬·끔 각각 `/api/stations`와 `/api/nowplaying/kbs-1fm`. Node 서버를 `FEATURE_NOW_PLAYING` 없이·`off`로 실행, 로컬 Worker | 비어 있음·`on`·`yes`·`1`은 켬, `off`·`false`·`0`(대소문자·앞뒤 공백 무시)은 끔. 켬: `hasNowPlaying` 56개, 방송 정보 200. 끔: `features.nowPlaying=false`, `hasNowPlaying` 0개, 방송 정보 404이고 방송사 요청 0번. Node 시작 메시지에 켬/끔 표시. 로컬 Worker는 `wrangler.jsonc` 값(off)을 따름 | 통과(2026-12-10). 2026-12-14부터 배포 값은 `on`이고 곡 정보 스위치는 TC-API-25 |
| TC-API-25 | FR-20, NFR-09 | 남은 시간 `secondsLeft()` 경계값 15가지(자정 넘김 `23:00`~`01:00`, 끝 `25:00`·`24:00`, 시작=끝, 끝 없음, 시작 없음, 시작 전). `FEATURE_SONG_INFO` 켬·끔으로 `/api/stations`의 `features`·`hasSong`과 `/api/nowplaying/{kbs-1fm, mbc-fm4u}` | 남은 초가 맞음(끝났으면 0, 모르면 null). 곡 정보 끔: `features.song=false`, `hasSong` 0개, `song` null. 켬: `hasSong` 3개(MBC 표준FM·FM4U·올댓뮤직), FM4U `song` 있음. `FEATURE_NOW_PLAYING=off`면 곡 정보도 꺼짐. 두 경우 모두 `hasNowPlaying` 58개(지역 MBC 추가 뒤 74개, 지역민방 추가 뒤 82개, EBS 추가 뒤 84개, 지역 CBS 추가 뒤 100개) | 통과(2026-12-14, 경계값 15/15. 13:27 KBS 1FM `12:00~14:00` 남은 1972초) |
| TC-API-26 | FR-15, FR-20 | `/api/nowplaying/{kbs-1fm, kbs-2fm, mbc-sfm, mbc-fm4u, sbs-powerfm, cbs-sfm, ifm, ytn, kbs-3radio}`를 `/api/stream/{id}?bora=1`과 비교 | 보이는 라디오 채널은 `bora`가 주소 API 결과와 같음(200 → `true`, 503 → `false`). 보이는 라디오가 없는 채널은 `null`. 프로그램 정보 없는 iFM도 `bora` 있음 | 통과(2026-12-14 13:37: KBS 1FM·2FM·SBS 파워FM·CBS 표준FM·iFM `true`, MBC 표준FM·FM4U `false`, YTN·KBS 3라디오 `null`) |
| TC-API-27 | FR-20 | `buildPrograms` 합치기 규칙(05:00 5분 토막, 매시 뉴스, `1,2부`·`3,4부`, `&amp;`), 지역 MBC 16개 채널을 지금·15:02·23:30·다음 날 03:00으로 `scheduleProgram`(당시 `mbcLocalProgram`). `/api/nowplaying/{mbc-sfm-jeju, mbc-fm4u-pohang, mbc-sfm-gangneung, mbc-sfm-busan}` | 토막은 앞 프로그램에 붙고 같은 제목은 하나로(예: 손석희의 12시 12:05~14:00). 16개 모두 제목·시각이 나오고 끝 시각은 다음 프로그램 시작. 춘천 03:00은 편성표에 없어 `null`. 포항은 진행자가 제목에 있으면 `host` 없음. 부산은 `program: null` | 통과(2026-12-14 14:27, 16/16) |
| TC-API-28 | FR-01, FR-20 | `buildPrograms`에 끝 시각 있는 항목·`계획정파`·빈 시간·`00:00`/`25:00` 혼합. 지역민방 8개를 지금·15:02·23:30·다음 날 03:00·05:30으로 `scheduleProgram`. `/api/nowplaying/{sbs-powerfm, sbs-lovefm, sbs-gorealra, knn-powerfm, kbc-myfm, jtv-magicfm}`, `/api/stations` | 끝 시각이 있으면 빈 시간은 `null`(KNN 러브FM·KBC 03:00). 8개 모두 프로그램·시각이 나옴. SBS 3개 `host` `null`. JTV `program: null`. 채널 173, `hasNowPlaying` 82, `desc` 97, SBS 순서 파워FM·러브FM·고릴라M, 주소 없음 | 통과(2026-12-14 14:44) |
| TC-API-29 | FR-15, FR-20 | `buildPrograms`에 `(1부)(재)`·`정파1`. `scheduleProgram('ebs', …)`를 EBS FM·반디로 지금·15:19·20:30·23:59. `/api/nowplaying/ebs-fm`·`ebs-bandi`, `/api/stream/ebs-fm?bora=1`, `/api/stations` | `윤고은의 EBS 북 카페(재)` 20:00~22:00 하나로, 정파 뒤는 없음. EBS FM `이승열의 세계 음악 기행` 14:00~16:00·`bora: true`, 반디는 20분 단위(캠페인 2분은 앞 강좌에 붙음). 영상 주소 200. 이름 `EBS 반디`, 설명 2개, `hasBora` 11, `hasNowPlaying` 84 | 통과(2026-12-14 14:55) |
| TC-API-30 | FR-20 | 본사 CBS 편성(`programAt`)을 00:30·07:30·10:02·15:02·21:30·23:30·23:59로. 지역 CBS 16개를 지금·11:30·23:30·다음 날 03:00으로 `scheduleProgram('cbsApp', …)`. `/api/nowplaying/{cbs-sfm, cbs-mfm, cbs-joy4u, cbs-sfm-jeonbuk, cbs-mfm-daegu, cbs-sfm-chuncheon}`, `/api/stations` | 본사 표준FM `송인찬의 어떤가요` 14:05~16:05(5분 뉴스 합침), 23:59에도 프로그램 있음. 지역 16개 모두 제목·시각, 전북 `청춘부흥회` 11:05~12:31, 울산·포항 03:00은 `정파`라 없음. `hasNowPlaying` 100, `desc` 100(JOY4U), 이름 `강원CBS 표준FM` | 통과(2026-12-14 15:12). 표준FM·음악FM 설명 추가 뒤 `desc` 118(CBS 19개 모두) |
| TC-API-31 | FR-25 | `curl /api/stations`. `src/freq.js`에 없는 id나 틀린 형식(`FM 101,5 제주`), FM이 있는 채널에 AM, 전국 채널이 아닌데 권역별, 없는 권역 id를 넣고 서버 시작 | `freq` 166개(없는 7개: KBS WORLD 2, 올댓뮤직, 보이는 라디오, 고릴라M, 반디, JOY4U), `kbs-1fm`은 `[{ band: FM, value: 93.1, area: 서울 }]`, 주소 없음. 틀린 데이터는 시작할 때 오류로 멈춤 | 통과(2026-12-14: 166·7, 주소 없음, 173·desc 118·np 100·bora 11 그대로). AM은 FM 없는 채널만으로 바꾼 뒤 AM 2개(한민족방송). 2026-12-14부터 FM 278개·AM 1개(TC-API-32) |
| TC-API-32 | FR-25 | `curl /api/stations`. `src/freq.js`를 읽은 뒤 국악방송에 `FM 98.5 부산`, FEBC 대전에 `FM 104.7 청주, 충주`, AFN Daegu에 `FM 88.1 해운대`, 한민족방송에 FM을 넣고 `src/stations.js` 읽기 | 국악방송 `[FM 99.1 서울·경기]`, 대전국악방송 `[FM 90.5 대전]`, AFN Daegu `[FM 88.5 대구]`, 한민족방송 `[AM 972 당진]`. 넣은 데이터는 "권역 밖 주파수 '부산'", "AREA_REGION에 없는 지역 '청주, 충주'"·"'해운대'", "FM이 있는 채널에 AM"으로 멈춤 | 통과(2026-12-14: 166개, FM 278·AM 1) |
| TC-API-33 | FR-20 | TBN 13개 `getNowPlaying`(실시간 듣기 페이지), `/api/nowplaying/tbn-*`, `/api/stations` | 13개 모두 프로그램·진행자·끝 시각, 지역 프로그램(충남은 대전과 같은 `스튜디오 1029`), 이름 `TBN 전남광주교통방송`, 설명 `교통정보 전문` | 통과(2026-12-15 09:46, 13개 `09:00~10:55 스튜디오 …`·진행자) |
| TC-API-34 | FR-20, FR-22 | 종교방송 27개: FEBC 13 `getNowPlaying`, WBS·BBS·CPBC `scheduleProgram`을 지금·00:30·05:30·12:02·23:58·토·일. BBS 5개 코드의 16~17시, CPBC 4개의 12시 비교. `npm run check -- febc`, `/api/stations` | FEBC 13개 프로그램·진행자(설교자)·시각, WBS 5개, BBS 5개 `좋은 아침 성전입니다` 09:00~10:00(5분 명상 합침), CPBC `참 좋은 오늘, 은빛수녀입니다`. 지역 편성이 다름(BBS 부산 `오후의 레벨업, 조예지입니다`·광주 `연지은의 행복한 만남`, CPBC `부산 cpbc뉴스`·`대구 cpbc뉴스`). FEBC 스트림 13/13 HLS·CORS 통과, `httpOnly` 18개 | 통과(2026-12-15 오전) |
| TC-API-35 | FR-01, FR-20 | 보도·기타 8개를 지금·00:30·05:30·07:58·12:02·23:58·토 10:00·일 15:00으로 `scheduleProgram`. `/api/nowplaying/{ytn, tbs-fm, obs, ifm, kookbang, kugak, kugak-gwangju, kugak-daejeon}` | YTN `장성철의 뉴스명당` 07:10~09:00(`1~2부`·`3~4부`·57분 날씨 합침), OBS `모닝브레이크` 09:00~12:04, iFM 00:30 `당신의 BGM` 00:00~06:00, KFN `국방광장 · 문성묵`(POST), TBS FM `유정현의 아침을 여는 클래식` 08:00~10:00(http). 국악방송 3곳은 09시에 각자 다른 프로그램, 12:02 광주는 편성표에 칸이 없어 없음. 이름 `KFN 라디오` | 통과(2026-12-15 오전) |
| TC-API-36 | FR-20 | 외국어 7개: TBS eFM·아리랑·부산영어방송·글로벌광주방송을 TC-API-35와 같은 시각으로. `/api/stations`, `/api/nowplaying/{afn-humphreys}` | 아리랑 `#DAILYK` 09:00~11:00(사이트 중계 주소 POST, 뉴스 5분 합침), 부산영어방송 화요일 `Sweet Date · Yunji Lee`·일요일 다른 표, 글로벌광주방송 `DAILY K`, eFM `MIXTAPE 1013`. AFN은 설명 `주한미군 방송`만. 전체 173개 중 `desc` 171(TBS FM·iFM 없음), `hasNowPlaying` 152, `/api/nowplaying` 52개 모두 200·프로그램 있음 | 통과(2026-12-15 오전) |
| TC-API-37 | FR-01, FR-05, FR-20, FR-25 | 마포FM: `npm run check -- mapofm`. `scheduleProgram`을 월 23:30, 화 06:55·10:20·12:30·19:10·23:30, 수 00:05·00:30·04:59, 토 08:30, 일 13:00으로. `/api/stations`, `/api/nowplaying/mapofm`, `/api/stream/mapofm` | 스트림 OK(`audio/mpeg`). 화 `방송개시멘트` 06:50~07:00, `BGM` 10:00~12:00(두 칸 합침), `복고복고`, `왁자지껄0020 (격) [서강대 서라운드]`, `BGM` 22:00~00:00, 수 00:05 `방송종료멘트`, 00:30·04:59 없음, 토 `김모씨의 주간날씨`, 일 `복고복고(수)`, 월 23:30 `뮤직홍 [웅바이의 인디아카이브]`. 목록 174개, `desc` 174, `hasNowPlaying` 153, `httpOnly` 18, 마포FM `freq` FM 100.7 마포·수도권 | 통과(2026-12-15 오전) |
| TC-API-38 | FR-01, FR-05, FR-25 | 성남FM: `npm run check -- seongnamfm`, 씨알 주소와 공식 듣기 주소의 응답 헤더 비교. `/api/stations`, `/api/stream/seongnamfm` | 스트림 OK(`audio/mpeg`), 두 주소 모두 `icy-name: SeongNamFM`·96kbps. 목록 175개, `desc` 175, `hasNowPlaying` 153(성남FM은 false), `httpOnly` 18, 성남FM `freq` FM 90.7 성남·수도권, 주소 https | 통과(2026-12-15 오전) |
| TC-API-39 | FR-01, FR-05, FR-25 | 서대문FM: `npm run check -- sdmfm`, 공식 듣기 주소(http)와 `https://icecast.radios.kr/sdmfm`의 응답 헤더·인증서·DNS 비교. `/api/stations`, `/api/stream/sdmfm` | 스트림 OK(`audio/mpeg`), 두 주소 모두 Icecast 192kbps·CORS 허용, 인증서 `icecast.radios.kr` 유효, DNS가 공식 주소의 IP. 목록 176개, `desc` 176, `hasNowPlaying` 153(서대문FM은 false), `httpOnly` 18, 서대문FM `freq` FM 91.3 서대문·수도권 | 통과(2026-12-15 오전) |
| TC-API-40 | FR-01, FR-05, FR-25 | 수원FM: `npm run check -- sonefm`, 씨알 주소와 공식 듣기 주소의 응답 헤더 비교. `/api/stations`, `/api/stream/sonefm` | 스트림 OK(`audio/mpeg`), 두 주소 모두 `icy-name: sonefm`·96kbps. 목록 177개, `desc` 177, `hasNowPlaying` 153(수원FM은 false), `httpOnly` 18, 이름 `수원FM`·설명 `수원공동체라디오`, `freq` FM 96.3 수원·수도권, 주소 https | 통과(2026-12-15 오전) |
| TC-API-41 | FR-01, FR-05, FR-25 | 단원FM: `npm run check -- dwfm`, 씨알 주소와 공식 듣기 주소의 응답 헤더 비교. `/api/stations`, `/api/stream/dwfm` | 스트림 OK(`audio/mpeg`), 두 주소 모두 `icy-name: RadioBOSS Stream`·128kbps. 목록 178개, `desc` 178, `hasNowPlaying` 153(단원FM은 false), `httpOnly` 18, 설명 `안산공동체미디어`, `freq` FM 88.7 안산·수도권, 주소 https | 통과(2026-12-15) |
| TC-API-42 | FR-01, FR-05, FR-25 | 공동체라디오 13곳(관악FM·GO구리FM·세종FM·옥천FM·GBS고려방송·순천FM·전주FM·SCN성서FM·대구동구FM·영주FM·상주FM·남해FM·연제FM): `npm run check -- <id>` 13개. `/api/stations` | 13곳 스트림 OK(`audio/mpeg`, 전주FM은 `jcfm1`). 목록 191개, `desc` 191, `hasNowPlaying` 153(13곳 모두 false), `httpOnly` 18, `freq` 184, 주소 모두 https | 통과(2026-12-15) |
| TC-API-43 | FR-20, NFR-09 | 곡 정보(06 §10.1, 05 §3.1). `node --test`로 네트워크 없이(시험 파일 `tests/song.test.js`는 Qwen 작업용이라 저장소에서 뺌): 1) `hasSongInfo`를 채널 191개에 2) 해석 함수 4개에 2026-12-22 실제 응답(MBC 표준FM `♬팔뚝 - 신명근` 14:50:49, SBS 고릴라M `END_TIME` 14:53:33·파워FM 14:41:52, KBS 2라디오 14:49:00+215초, CBS 표준FM `A Thousand Years - Christina Perri`·빈 `TITLE`)과 경계 시각(끝+60초는 곡, +61초는 없음, MBC 10분) 3) `fetch`를 바꿔 끼운 `getSong` 13개 채널의 묻는 주소(SBS slug, KBS 두 단계, CBS ch 번호) 4) `handleApi`로 `/api/song/{nope, kbs-1fm, mbc-chm, ytn}`·스위치 끔, `/api/stations`의 `hasSong` 5) 모양이 다른 값(배열·객체가 아님, `null` 항목, 숫자 제목, 읽을 수 없는 시각, KBS 길이 없음)과 MBC `RegDate`가 `now`보다 19초 뒤 | 1) `true`는 13개(`mbc-sfm`, `mbc-fm4u`, `sbs-powerfm`, `sbs-lovefm`, `sbs-gorealra`, `kbs-1radio`, `kbs-2radio`, `kbs-3radio`, `kbs-2fm`, `kbs-hanminjok`, `cbs-sfm`, `cbs-mfm`, `cbs-joy4u`) 2) 06 §10.1 표대로 3) 주소가 06 §10.1과 같음, KBS 프로그램 코드가 없으면 두 번째 주소를 묻지 않음 4) 404 문구 05 §3.1, 스위치 끔이면 `hasSong` 0개, 켬이면 13개 5) 예외 없이 `null`, MBC는 곡 | 통과(2026-12-23, `make test T=song` 10개 모두 통과) |
| TC-API-44 | FR-28 | 편성표·홈페이지 데이터(06 §2). `node --test`로 네트워크 없이(시험 파일 `tests/home-data.test.js`·`timetable-data.test.js`·`home-research.test.js`·`timetable-research.test.js`는 조사 작업용이라 저장소에서 뺌): 1) 채널 191개의 `home`·`timetable`이 조사 결과(03 §2.12·§2.13)와 같고, 없으면 필드가 없다 2) 조사 결과 주소가 http(s)이고 날짜·요일 매개변수, API·스트림·SNS 주소가 아니며 증거 원본이 있다 3) `handleApi`로 `/api/stations`가 두 필드를 그대로 보낸다 | 모두 통과. `home` 185개, `timetable` 138개 | 통과(2026-12-23). 서로 다른 주소(홈페이지 120, 편성표 124)는 같은 날 모두 200 |
| TC-API-24 | FR-22 | `/api/listen/{febc-seoul, kbs-1fm, mbc-fm4u, cbs-mfm, no-such}`(Node·로컬 Worker). 28개 http 전용 주소를 Chrome 159 탭에서 직접 열기 | 302와 `Location`(FEBC는 http, 나머지는 https 토큰 주소), 없는 id는 404, `cache-control: no-store`. 탭 직접 재생은 참고 기록 | 통과. 탭 직접 재생은 Linux 헤드리스 Chrome에서 15/28(FEBC 10개·원주MBC FM4U는 멈춤, 원주MBC 표준FM·글로벌광주방송은 원래 끊김). FEBC는 Windows Chrome에서 재생, Ubuntu Chrome에서 안 됨(사용자 확인) |
| TC-API-18 | NFR-03 | 해석기 채널 전부의 주소를 받아 `cacheTtlMs` 계산. 경계값(이미 만료, 2시간 남음, 깨진 토큰, 토큰 없는 주소) | 06 §7 표와 같음. 경계값은 0, 1시간, 30분, 12시간 | 통과(2026-12-10: KBS 46개 12시간, SBS 6시간, EBS FM 12시간, MBC 30분, AFN 12시간, 부산MBC 0) |

## 5. 브라우저 시나리오 (TC-UI)

### 5.1 실행 방법

헤드리스 Chrome을 `--remote-debugging-port`로 띄우고, Node 22의 내장 `WebSocket`으로 Chrome DevTools Protocol(CDP)에 붙어 조작했다.

- 버튼 클릭은 `Runtime.evaluate`로 `click()`을 호출한다.
- "재생 중"은 상태 문구가 "재생 중"이고, **2.5초 동안 미디어의 `currentTime`이 실제로 늘어날 때**만 인정한다.
- URL 복사는 스크립트 `click()`이 사용자 입력으로 인정되지 않아 실패한다. 그래서 `Emulation.setFocusEmulationEnabled`로 포커스를 주고 `Input.dispatchMouseEvent`로 실제 마우스 클릭을 보내서 확인했다.
- 헤드리스 Chrome은 마우스가 없는 기기(`hover: none`)로 보고한다. 마우스 올림 효과(07 §7)를 볼 때는 `--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4`로 띄운다. 터치는 `Emulation.setTouchEmulationEnabled`로 흉내 내지만, 휴대폰처럼 누른 요소에 `:hover`를 남기지 않으므로 `CSS.forcePseudoState`로 건다.
- 스크립트는 첫 인자로 열 주소를 받는다(기본 http://localhost:3000/). 로컬 Worker는 `http://127.0.0.1:8787/`, HTTPS 확인은 `https://127.0.0.1:8788/`에 Chrome `--ignore-certificate-errors`를 붙여 실행했다.

기준 구현에서는 이 스크립트를 임시로 작성해 실행했다. 저장소에 정식으로 넣는 일은 개선 과제 I-01이다.

### 5.2 케이스

| ID | 관련 | 절차 | 기대 결과 | 기준 결과 |
|---|---|---|---|---|
| TC-UI-01 | FR-01, FR-02 | 페이지 열기 | 수도권 탭 선택, 그룹별 채널 32개 | 통과(32개) |
| TC-UI-02 | FR-05, FR-08 | KBS 1FM 클릭 | 재생 중, 재생 시간 증가 | 통과 |
| TC-UI-03 | FR-05 | MBC FM4U 클릭 | 〃 | 통과 |
| TC-UI-04 | FR-05 | SBS 파워FM 클릭 | 〃 | 통과 |
| TC-UI-05 | FR-05 | CBS 음악FM 클릭 | 〃 | 통과 |
| TC-UI-06 | FR-05 | EBS FM 클릭 | 〃 | 통과 |
| TC-UI-07 | FR-05 | WBS 서울원음방송 클릭(MP3 직접) | 〃 | 통과 |
| TC-UI-08 | FR-05 | AFN FM Humphreys 클릭(MP3 직접) | 〃 | 통과 |
| TC-UI-09 | FR-09 | KBS 2FM → MBC 표준FM → YTN을 연달아 클릭 | YTN만 재생, YTN 카드만 선택 표시 | 통과 |
| TC-UI-10 | FR-06 | 재생 중 재생 버튼 클릭 | "정지됨", 미디어 멈춤 | 통과 |
| TC-UI-11 | FR-06 | 정지 상태에서 재생 버튼 클릭 | 다시 재생 | 통과 |
| TC-UI-12 | FR-15 | KBS 2FM 재생 후 "보이는 라디오로 전환" | 영상 요소로 재생, 영상 폭 > 0, "보이는 라디오 재생 중" | 통과(영상 폭 1280) |
| TC-UI-13 | FR-15 | "일반 라디오로 전환" | 오디오 요소로 재생 | 통과 |
| TC-UI-14 | FR-13 | 실제 마우스로 URL 복사 클릭 | "스트림 URL을 복사했습니다", 클립보드 = 현재 주소 | 통과(실제 클릭 방식으로 재확인) |
| TC-UI-15 | FR-05 | 부산 권역에서 부산MBC FM4U 클릭 | 재생(날짜코드 주소) | 통과 |
| TC-UI-16 | FR-05 | KBS부산 1FM(2026-12-14 전 이름 "음악FM") 클릭 | 재생(KBS 지역국 코드) | 통과 |
| TC-UI-17 | FR-10 | 끊긴 채널 클릭(2026-12-10부터 원주MBC 표준FM. KNN 러브FM은 복구됨) | 1회 재시도(`fresh=1`) 후 "이 채널은 지금 재생할 수 없습니다" | 통과(2026-12-10 원주MBC, 로컬 Worker: 주소 요청 2번 `?`·`?fresh=1`) |
| TC-UI-18 | FR-05 | 제주 권역에서 제주MBC 표준FM 클릭 | 재생(중간 인증서 누락 서버도 Chrome은 재생) | 통과 |
| TC-UI-19 | FR-03 | 페이지 새로고침 | 제주 탭이 선택된 상태 | 통과 |
| TC-UI-20 | FR-11 | 재생 중 초기화 | "채널을 선택해 주세요", 동작 버튼 숨김, 선택 표시 없음, 탭 제목이 기본 제목(07 §3) | 통과(2026-12-11 제목을 바꾼 뒤 다시 확인: 재생 "KBS 1라디오 \| k-iradio" → 초기화 기본 제목). 2026-12-14 삭제(FR-11 삭제) |
| TC-UI-21 | 전체 | 위 시나리오 동안 페이지 예외 수집 | JS 예외 0건 | 통과 |
| TC-UI-22 | FR-15 | 영상 없는 시간에 CBS 표준FM·KBS 1FM 재생 후 "보이는 라디오로 전환" | 알림 "…보이는 라디오…", 라디오가 끊기지 않고 계속 재생, 버튼 문구 그대로 | 통과(2026-12-09 14시) |
| TC-UI-23 | FR-16 | 영상 없는 시간에 MBC 보이는 라디오 클릭 | 상태 줄 "지금은 보이는 라디오 방송 시간이 아닙니다" | 통과(2026-12-10 11시, 새 API. 다음 영상 편성이 14시 FM4U인 시간. 12-09 14시의 통과는 옛 API가 500을 낸 결과라 무효). 2026-12-14부터 먼저 확인하고 알림만 띄운다(TC-UI-46) |
| TC-UI-24 | FR-15 | 영상 프로그램 시간(예: CBS 18:00~19:30)에 CBS 표준FM 보이는 라디오 | 영상 재생 | 미실시 |
| TC-UI-25 | FR-20 | MBC 표준FM, KBS 2FM, SBS 파워FM, CBS 음악FM 재생 | 채널명 아래 프로그램(·진행자), MBC는 "♪ 곡" 줄. OS 미디어 정보도 곡/프로그램으로 바뀜 | 통과. 2026-12-22부터 곡은 버튼을 누를 때(TC-UI-60) |
| TC-UI-26 | FR-20 | YTN 재생, 이어서 정지 | 프로그램·곡 줄 숨김 | 통과. 2026-12-14부터 정지하면 둘째 줄이 채널 설명(TC-UI-51) |
| TC-UI-27 | FR-15, FR-16 | MBC 영상이 표준FM에서 나갈 때: 표준FM 보이는 라디오, FM4U 보이는 라디오, MBC 보이는 라디오 채널 | 표준FM 영상 재생 / FM4U는 "표준FM에서 방송 중" 알림과 라디오 유지 / 영상 채널 재생 | 통과(2026-12-09 14시대) |
| TC-UI-28 | FR-20 | 프로그램이 바뀌는 시각을 넘겨 계속 듣기 | 30초 안에 새 프로그램 이름으로 바뀜 | 미실시 |
| TC-UI-29 | FR-20 | MBC FM4U 재생 → 35초 지켜보기 → 다른 탭으로 전환해 65초 → 원래 탭으로 → 32초 → 정지 후 탭 숨김·보임 | `/api/nowplaying` 요청: 보일 때 30초마다(35초에 2번), 숨긴 동안 0번, 다시 보이면 즉시 1번 후 30초 주기(중복 없음), 정지 상태는 0번. 숨긴 동안 소리 계속, 보이던 정보 유지 | 통과(2026-12-10, 헤드리스 Chrome의 실제 탭 전환). 2026-12-14부터 30초 주기는 곡 정보 채널(`hasSong`)만이고, 프로그램 이름은 TC-UI-37. 2026-12-22부터 30초 주기 없음(TC-UI-60) |
| TC-UI-30 | FR-07, NFR-06 | KBS 1FM 재생 중 스피커 아이콘 클릭 2번 → 음소거 중 슬라이더 0.5 → 슬라이더 0 후 아이콘 클릭 → 아이콘에 포커스 후 Space → KBS 2FM 보이는 라디오에서 아이콘 클릭, 영상 자체 컨트롤로 음소거 해제·볼륨 0.3 → 새로고침 | 음소거 시 X 아이콘·`aria-pressed=true`·재생 계속, 해제 시 볼륨 그대로 / 슬라이더를 움직이면 해제 / 0에서 누르면 0.5로 복원 / Space로 토글 / 영상도 음소거되고 자체 컨트롤 변경이 아이콘·슬라이더·저장값에 반영 / 새로고침 후 볼륨 0.3, 음소거 풀림 | 통과(2026-12-10, 12개 확인 항목) |
| TC-UI-31 | FR-22 | HTTPS로 열고 9개 권역 탭을 차례로 눌러 `.channel.is-http` 수집, 바닥글 확인 | "새 탭" 배지·툴팁 채널 28개(전체 권역 합. 2026-12-11 BBS 대구가 http로 바뀌어 29개 → 글로벌광주방송이 https로 바뀌어 다시 28개), 하단 안내문(70자 미만) 보임 | 통과(2026-12-10, `wrangler dev --local-protocol https`. 2026-12-11 재실시 29개, http 페이지에서 BBS 대구 재생 포함 16/16). 2026-12-14부터 배지는 글자 대신 ↗ 아이콘(TC-UI-48) |
| TC-UI-32 | FR-22 | HTTPS에서 CBS 음악FM을 듣다가 CPBC 가톨릭평화방송(http 전용)을 실제 마우스로 클릭. 이어서 ▶ 클릭 | 새 탭이 열려 방송사 http 주소(m3u8)로 넘어가고 재생됨. 이 페이지는 "새 탭에서 열었습니다"(오류 아님), 앞 채널 소리 멈춤, URL 복사 사용 가능(새 탭 버튼은 2026-12-14 뺌), 혼합 콘텐츠 경고 없음. ▶를 누르면 새 탭을 다시 엶 | 통과(2026-12-10) |
| TC-UI-33 | FR-22, FR-05 | HTTPS에서 CBS 음악FM·MBC FM4U·KBS 1FM 재생. 이어서 http 페이지(로컬 Worker)를 열어 FEBC 서울극동방송 재생 | HTTPS에서도 https 채널은 재생. http 페이지에서는 새 탭 배지·안내문이 없고 FEBC가 이 페이지에서 재생 | 통과(전체 15/15, 2026-12-10) |
| TC-UI-34 | FR-23, NFR-04 | 재생 바 오른쪽 테마 전환 버튼: OS 라이트로 처음 열기 → 마우스로 누르기 → 새로고침 → 키보드 Enter → 저장값 지우고 OS 다크 → OS를 라이트로 → 예전 값 `system` → 스크립트 끄고 OS 다크 → 다른 탭에서 누르기. 바닥글 두 줄. KBS 1FM 재생 중 1200px·375px·320px | 버튼은 누르면 바뀔 모드를 보임(라이트 화면 "☾ 다크 모드", 다크 화면 "☀ 라이트 모드"), 툴팁 "누르면 … 바뀝니다", 접근 이름 "… 전환". 누르면 반대 모드로 바뀌고 저장. 새로고침 때 `<body>`가 생기기 전에 이미 적용(깜빡임 없음). 고른 적 없으면 OS를 따라 새로고침 없이 바뀜. 스크립트 전에도 CSS로 버튼 글자가 맞음. 다른 탭도 따라 바뀜. 바닥글에서 "스트림은 각 방송사가 제공합니다" 빠짐, 새 탭 안내에 새로고침. 480px 이하는 테마 버튼은 아이콘만(접근 이름은 그대로)·음소거와 볼륨 슬라이더는 보임, 375·320px에서 가로 넘침 없고 채널명이 잘리지 않음 | 통과(16/16, 2026-12-10). 음소거 TC-UI-30 재실행 12/12. 2026-12-14부터 테마 버튼은 위 막대 오른쪽(TC-UI-49), 2026-12-15부터 좌우 슬라이드 스위치(TC-UI-54) |
| TC-UI-35 | FR-07, NFR-04 | KBS 1FM 재생 중 375px·320px 폰 화면, 375px에서 슬라이더 왼쪽 누르기·스피커 두 번, 1200px. 브라우저 정보를 아이폰 17(iOS 26 Safari)·아이패드(Mac + 터치)·Mac Safari·안드로이드 Chrome으로 바꿔 열기. `volume`이 1로 고정되는 브라우저(예전 iOS 흉내)를 375px·1024px로. 실제 아이폰 17 Safari에서 슬라이더 움직이기 | 폰에서도 [음소거][가로 슬라이더]가 한 줄(375px 72px, 320px 56px), "KBS 1FM" 안 잘림, 가로 넘침 없음. 슬라이더 왼쪽은 작게, 미디어 음량 반영. 스피커는 음소거·해제. PC 110px. 아이폰·아이패드는 슬라이더 없이 음소거 버튼만(값 확인은 0.5로 통과해도), Mac·안드로이드는 슬라이더 보임. 예전 iOS 흉내도 음소거 버튼만 | 통과(15/15, 2026-12-10). 실제 아이폰 17: 391640a에서는 값 확인만 해서 슬라이더가 보였고 움직여도 소리가 그대로였다. 음소거 버튼은 동작(사용자 확인) → 기기 이름으로 구분하도록 고침, 아이폰 재확인 필요. 2026-12-14부터 480px 이하에서는 슬라이더를 숨긴다(04 ADR-25, TC-UI-44) |
| TC-UI-37 | FR-20, NFR-09 | 헤드리스 Chrome에서 `/api/nowplaying` 응답을 바꿔 끼워: KBS 1FM 재생(남은 8초) → 끝난 프로그램(0) → 새 프로그램(3600초) → 탭 숨김 5초·보임(실패 응답) → 15초. 이어서 곡 정보를 켠 서버에서 MBC FM4U(3600초) 33초 → 정지 32초 | 요청 간격 13초(8초+5초) → 60초 → 이후 조용. 숨긴 동안 0번, 다시 보이면 즉시 1번, 실패 뒤 15초 동안 0번(10분 기다림). 표시는 A → B, 실패해도 B 유지. FM4U는 30초마다. 정지 뒤 0번 | 통과(2026-12-14, 간격 13.0초·60.0초, FM4U 30.0초, 스크립트 오류 0) |
| TC-UI-38 | FR-15 | 헤드리스 Chrome으로 KBS 1FM·MBC 표준FM·SBS 파워FM·iFM·YTN 차례로 재생, MBC 표준FM에서 전환 버튼 누르기, KBS 1FM에서 영상으로 전환·복귀. 1100px 라이트, 390px 다크 화면 찍기 | 나오는 채널은 강조 테두리와 점·툴팁, MBC 표준FM은 점선·"보이는 라디오 없는 시간", 누르면 알림 "지금은 보이는 라디오 방송 시간이 아닙니다"이고 라디오 계속(2026-12-14 오후부터: 같은 문구 "보이는 라디오로 전환"에 비활성, 툴팁). YTN은 버튼 없음. 영상 재생 중에는 "일반 라디오로 전환"(표시 없음), 복귀하면 다시 강조. 방송 정보 요청은 채널 선택·전환마다 1번 | 통과(2026-12-14, 요청 7번, 스크립트 오류 0). 비활성으로 바꾼 뒤(16:30): KBS 2FM 강조·누를 수 있음, MBC 표준FM·CBS 표준FM 문구 그대로 비활성(흐림 0.45)·툴팁, KBS 2FM 영상 전환·복귀 정상(1100px 라이트·390px 다크, 스크립트 오류 0). 2026-12-14부터 전환 버튼은 아이콘(TC-UI-50) |
| TC-UI-39 | FR-01 | 수도권·부산 MBC 묶음을 1100px(라이트·다크)과 390px에서 찍기. 수도권 KBS 묶음 390px 다시 찍기 | MBC 카드에 설명(표준FM "종합", FM4U "대중음악·연예오락", 올댓뮤직 "24시간 논스톱 음악", 보이는 라디오 "표준FM·FM4U 영상"), 지역 MBC도 같음. 이름 "MBC 올댓뮤직". 390px에서 "MBC 보이는 라디오"가 낱말 중간("라디/오")이 아니라 "MBC 보이는 / 라디오"로 줄바꿈. KBS 카드는 그대로 | 통과(2026-12-14, 스크립트 오류 0) |
| TC-UI-40 | FR-20 | 헤드리스 Chrome으로 제주MBC 표준FM, 춘천MBC FM4U, 포항MBC FM4U, 부산MBC 표준FM 재생 | 지역 MBC 3곳은 재생 바에 프로그램 이름(툴팁에 시각). 부산은 프로그램 줄 숨김 | 통과(2026-12-14, 스크립트 오류 0) |
| TC-UI-41 | FR-01, FR-20 | 헤드리스 Chrome으로 SBS 파워FM, KNN 러브FM, KBC 마이FM, JTV 매직FM 재생. 부산 권역 SBS·지역민방 카드 | 앞의 3개는 재생 바에 프로그램 이름, JTV는 줄 숨김. 카드에 설명(`SBS 파워FM 네트워크` 등)이 한 줄로 보임 | 통과(2026-12-14, 스크립트 오류 0) |
| TC-UI-42 | FR-15, FR-20 | 헤드리스 Chrome으로 EBS FM 재생(15초) → 보이는 라디오로 전환 → 되돌리기 → 반디 재생. 받은 조각의 화질 단계를 셈. 같은 절차를 바꾸기 전 `app.js`로도 | 소리 재생은 `b500000`만(바꾸기 전 `b2000000`). 보이는 라디오는 1280×720 영상·`b2000000`, 버튼 `일반 라디오로 전환`. 되돌리면 영상 숨김·소리 재생. 반디는 프로그램 줄. 카드에 `보이는` 배지와 설명 | 통과(2026-12-14, 스크립트 오류 0) |
| TC-UI-43 | FR-20 | 헤드리스 Chrome으로 CBS 표준FM, 부산CBS 표준FM, 대구CBS 음악FM, 강원CBS 표준FM 재생. 강원 권역 CBS 카드 | 4개 모두 재생 바에 프로그램 이름(툴팁에 시각). 카드에 `CBS JOY4U`·`크리스천 음악`, `강원CBS 표준FM`·`시사·교양·종교` | 통과(2026-12-14, 스크립트 오류 0) |
| TC-UI-44 | FR-07, FR-25, NFR-04 | 헤드리스 Chrome으로 JIBS 뉴파워FM(제주), G1 프레쉬FM(강원), KBS 1라디오·한민족방송(수도권), EBS FM(수도권·부산), 국방FM(수도권·부산·강원), 아리랑(수도권·제주), CBS JOY4U 재생. 390px 라이트·320px 다크·1080px. EBS FM을 듣는 중 권역 탭을 수도권 → 부산 → 전북 → 제주로 바꾸고 주파수 누르기 | 390px: `FM 101.5 · 98.5MHz`, `FM 105.1MHz 외 3`, `FM 97.3MHz`(AM 없음), `AM 972 · 1170kHz`, EBS FM 수도권 `FM 104.5MHz`·부산 `FM 107.7MHz 외 3`, 국방FM 수도권 `FM 96.7MHz 외 2`·부산 없음·강원 `FM 96.7MHz 외 3`, 아리랑 수도권 없음·제주 `FM 88.7 · 88.1MHz`, JOY4U 없음. 320px: `FM 101.5 외 1`, `FM 105.1 외 3`, `FM 97.3MHz`, `AM 972 외 1`, `FM 104.5MHz`, `FM 107.7 외 3`. 권역을 바꾸면 `FM 104.5MHz` → `FM 107.7MHz 외 3` → `FM 106.9MHz` → `FM 107.3 · 104.9MHz`, 제주에서 누르면 `제주 FM 107.3MHz · 서귀포 FM 104.9MHz`. 줄 넘침 없음(잘린 숫자 없음). 480px 이하 볼륨 슬라이더 숨김, 1080px 보임. 채널 이름 `JIBS 뉴파워FM`·`G1 프레쉬FM` 안 잘림 | 통과(2026-12-14, 스크립트 오류 0) |
| TC-UI-45 | FR-25 | 390px에서 JIBS 재생 중 주파수 누르기, 마우스 올리기, `setPhase('error')` | 알림 `제주 FM 101.5MHz · 서귀포 FM 98.5MHz`(4초), 툴팁 같은 내용, 오류일 때 주파수 숨김 | 통과(2026-12-14) |
| TC-UI-46 | FR-04, FR-15, FR-16 | 영상 없는 시간(16:33)에 헤드리스 Chrome으로 수도권 목록의 배지 읽기, 아무것도 안 듣는 중 MBC 보이는 라디오 클릭, KBS 1FM 재생 중 MBC 보이는 라디오 클릭 | 배지 12개 모두 `보이는`(MBC 보이는 라디오 포함). 두 경우 모두 알림 "지금은 보이는 라디오 방송 시간이 아닙니다", 채널 선택은 그대로(처음엔 없음, 다음엔 KBS 1FM 재생 계속·카드 강조 유지). 주소 요청은 `mbc-bora` 1번 | 통과(2026-12-14, 스크립트 오류 0) |
| TC-UI-47 | FR-07 | 헤드리스 Chrome으로 저장값 없이 열기 → KBS 1FM 재생 → 슬라이더 80·50·25·10% → 음소거·해제 → 영상 자체 컨트롤 `volume` 0.36 → 새로고침 | 기본 100%(배율 1). 배율이 위치의 제곱(0.64·0.25·0.0625·0.01), 툴팁 "볼륨 50%"·`aria-valuetext` "50%", 음소거 중 "(음소거)". 영상 컨트롤 0.36 → 슬라이더 60%. 새로고침 뒤 60% 유지 | 통과(2026-12-14, 스크립트 오류 0) |
| TC-UI-48 | FR-04, FR-22 | 헤드리스 Chrome으로 1100px·390px·320px(라이트·다크) 수도권·부산·울산·경남 목록. HTTPS(로컬 Worker)와 http(로컬 Node) | 배지가 이름 첫 줄 오른쪽에 붙고 세로 가운데가 첫 줄과 같음(차이 0px, "MBC 보이는 / 라디오"처럼 이름이 두 줄이어도). 수도권 "보이는" 12개. HTTPS에서 ↗ 아이콘(수도권 2개, 부산·울산·경남 5개, 화면 낭독기 "새 탭에서 열림"), http에서는 없음 | 통과(2026-12-14, 스크립트 오류 0) |
| TC-UI-49 | FR-01, NFR-04 | 헤드리스 Chrome으로 1100px(라이트·다크)·390px(라이트·다크)·320px: 열기 → KBS 1FM 재생 → 700px 스크롤 → 알림 띄우기 → 스크롤한 채 권역 탭 누르기 → 끝까지 스크롤. HTTPS(로컬 Worker)에서 KBS 1라디오 보이는 라디오, 부산·울산·경남 EBS FM 주파수 목록 알림 | 위 막대(권역 탭·테마)가 스크롤해도 맨 위(0px), 재생 영역이 맨 아래(틈 0px). 알림은 재생 영역 위 약 12px, 390px에서 긴 알림도 화면 안(16~374px). 권역을 바꾸면 맨 위로(스크롤 0). 끝까지 내리면 바닥글이 재생 영역 위에 보임. 영상은 조작 줄 위(재생 영역 390px에서 355px, 1100px에서 512px) | 통과(2026-12-14, 스크립트 오류 0) |
| TC-UI-50 | FR-13, FR-15 | 헤드리스 Chrome으로 1100px 라이트·390px 다크·320px: 채널 고르기 전 → KBS 3라디오 → 수도권 보이는 라디오 채널을 차례로(영상 나옴·안 나옴 찾기) → 나오는 채널에서 전환·복귀 → 부산 CPBC 부산가톨릭평화방송. 오른쪽 묶음의 아이콘 간격 재기 | 고르기 전에는 URL 복사·전환 아이콘 숨김, 재생 영역 77px. 재생 중 94px, 초기화 버튼 없음. URL 복사는 채널명 오른쪽(틈 2px, 세로 가운데 같음). KBS 3라디오: 전환 비활성 "보이는 라디오가 없는 채널입니다". KBS 1라디오(영상 나옴): 강조색, 누르면 영상과 음표 아이콘·"일반 라디오로 전환", 다시 누르면 복귀. KBS 1FM(안 나옴): 비활성. 320px에서 긴 채널명은 채널명만 말줄임. 아이콘 사이·음소거~슬라이더 17px | 통과(2026-12-14, 스크립트 오류 0). 2026-12-15부터 640px 이상은 전환 버튼에 글자도(TC-UI-55) |
| TC-UI-51 | FR-20 | 헤드리스 Chrome으로 1100px 라이트·390px 다크·320px: 채널 고르기 전 → 수도권 KBS 1FM → MBC 표준FM → YTN → TBN 경인 → SBS 파워FM(채널마다 누른 직후와 3.5초 뒤) → 곡 정보를 넣어 그리기 → 정지. 재생 영역 높이 변화를 `ResizeObserver`로 기록 | 높이가 처음부터 끝까지 94px 한 번도 안 바뀜. 둘째 줄: 누른 직후 채널 설명("클래식FM · 클래식·국악") → 받으면 프로그램("FM 실황음악 · 최은규"). YTN·TBN 경인(설명·정보 없음)은 빈 줄. 곡은 "두시탈출 컬투쇼 · 김태균 · ♪ 하얀 눈이 내리네요 - 태진아" 한 줄, 툴팁에 시각과 곡. 정지하면 채널 설명 | 통과(2026-12-14, 스크립트 오류 0) |
| TC-UI-52 | FR-25 | 헤드리스 Chrome으로 1100px·390px에서 수도권 국악방송·KBS 한민족방송, 대전·세종·충남 대전국악방송, 대구·경북 AFN FM Daegu, 부산·울산·경남 EBS FM 재생 | "FM 99.1MHz", "AM 972kHz", "FM 90.5MHz", "FM 88.5MHz", EBS FM "FM 107.7MHz 외 3"(그대로). 툴팁은 "서울·경기 FM 99.1MHz"처럼 한 지역 | 통과(2026-12-14, 스크립트 오류 0) |
| TC-UI-53 | FR-15 | 헤드리스 Chrome으로 1100px 라이트·390px 다크: 수도권에서 지금 영상이 나오는 채널 찾기 → 보이는 라디오로 전환 → 정지 → 다시 재생 → 일반 라디오로 전환 | 듣는 중(영상 아이콘)과 보이는 라디오 재생 중(음표 아이콘) 모두 강조색, 누를 수 있음. 정지하면 보통 색. 일반 라디오로 돌아가면 영상 아이콘 강조색 | 미실시. 2026-12-22부터 강조색 없음(04 ADR-33), 색은 TC-UI-60 |
| TC-UI-54 | FR-23, NFR-04 | 헤드리스 Chrome으로 1100px·390px·320px, OS 라이트·다크마다: 저장값 없이 열기 → 누르기 → 다시 누르기. 저장값 `dark`·OS 라이트로 390px 열기. 동작 줄이기 설정 | 라이트면 손잡이 왼쪽(해), 오른쪽에 "라이트 모드". 다크면 손잡이 오른쪽(달), 왼쪽에 "다크 모드"(둘 다 한 줄). 누를 때마다 화면·손잡이·접근 이름("라이트 모드, 다크 모드로 전환" ↔ "다크 모드, 라이트 모드로 전환")·툴팁·저장값이 반대로. 저장값 `dark`면 첫 화면부터 손잡이 오른쪽. 1100px 110×36px(손잡이 30px, 0 ↔ 74px 이동)·권역 탭 안 넘침. 480px 이하 글자 대신 바뀔 모드 아이콘, 58×32px(손잡이 26px, 0 ↔ 26px 이동). 가로 넘침 없음. 동작 줄이기면 전환 0초 | 통과(2026-12-15, 스크립트 오류 0) |
| TC-UI-55 | FR-15 | 헤드리스 Chrome으로 1100px 라이트·다크, 800px 다크, 768·767·640·639px, 폰 가로 667·724·750·780px(높이 360px), 390px: KBS 3라디오 → KBS 1라디오. 1100px에서 영상이 나오는 채널로 전환·복귀, MBC 보이는 라디오. 같은 버튼에서 `.is-video`만 바꿔 폭 비교 | 640px 이상은 아이콘 + "보이는 라디오로 전환"(영상 중·영상 채널은 "일반 라디오로 전환"), 158×32px 알약, 두 문구 폭 같음, 글자 세로 가운데가 아이콘과 같음, 글자~음소거 아이콘 17px. 나오면 강조색, KBS 3라디오·영상 채널은 흐림(0.4). 639px 이하는 아이콘만(32px). 640px에서 채널명 칸 214px(390px 세로 230px), "KBS WORLD English" 안 잘림. 가로 넘침 없음 | 통과(2026-12-15, 스크립트 오류 0) |
| TC-UI-56 | FR-20 | 헤드리스 Chrome으로 1100px 라이트·390px 다크·320px 다크: 저장값 없이 열기 → 첫 채널(KBS 1라디오)을 누르고 3.5초 뒤 | 고르기 전: 채널명 "채널을 선택해 주세요", 둘째 줄 흐린 "방송을 누르면 바로 재생됩니다"(320px에서도 안 잘림). 두 줄 묶음의 세로 가운데가 재생 버튼 가운데와 같음. 고른 뒤: `.is-empty` 없음, 채널명 아래 프로그램. 재생 영역 높이 93.5 → 94px(0.5px 차는 URL 복사 아이콘이 보이면서 생기며 이전부터 있음). 가로 넘침 없음 | 통과(2026-12-15, 스크립트 오류 0) |
| TC-UI-57 | FR-26, FR-23, NFR-04 | 헤드리스 Chrome으로 1100px·390px, OS 라이트·다크: 저장값 없이 열기 → (메뉴 닫힌 채) 네 조합의 ⋮ 점 색 재기 → ⋮ 누르기 → 오렌지 고르기 → 새로고침 → 키보드(⋮에 포커스 후 ↓·↓·↓·End·Home·Esc, ↑, Tab, Enter·↑·Enter, Space·Space) → ⋮ 열고 바깥 누르기 → ⋮ 두 번 누르기 → 저장값 `default`로 열기. 화면 모드 스위치 누르기. 위 막대와 메뉴 화면 찍기 | 처음엔 파랑(`data-skin` 없음): 라이트 `#f2f2f7`·`#0071e3`, 다크 `#2c2c2e`·`#3a3a3c`·`#3571c1`·`#4f86cf`·`#64b5ff`. ⋮는 세로 점이고 점 색은 `--muted`(검정 아님), 위 막대 위 대비 파랑 5.99 / 5.13, 오렌지 5.55 / 5.74. 메뉴 항목은 파랑 → 오렌지 순서. 누르면 메뉴가 열리고 `aria-expanded="true"`, 고른 항목에 포커스. 오렌지를 고르면 `data-skin="orange"`·`radio.skin=orange`·메뉴 닫힘·포커스는 ⋮, 색은 예전 기본 값 그대로(`#f6f5f2`·`#e8553d`, 다크 `#151514`·`#f06a50`·`#1a0c08`), 알약 탭. 새로고침 직후(스크립트 전)에도 `data-skin="orange"`. 두 테마 모두 위 막대 58px. 화살표는 끝에서 처음으로 돌고, Esc는 ⋮로, Tab은 다음 요소로, Enter·Space로 열고 고름. 바깥을 누르거나 ⋮를 다시 누르면 닫힘. 저장값 `default`는 파랑. 스위치로 다크 고정해도 파랑 유지. 390px에서 ⋮ 32px, 메뉴가 화면 안. 강조 줄 위 견본이 보임 | 통과(2026-12-15, 35건). 같은 날 메뉴 구조(테마 하위 메뉴)·키보드가 바뀌어 그 부분은 TC-UI-58로 확인 |
| TC-UI-58 | FR-26, FR-27 | 헤드리스 Chrome으로 1100px(라이트·다크, 파랑·오렌지), 390·320px 터치: ⋮ 누르기 → 테마 줄에 마우스 올리기 → 오렌지에 올리기 → 공유 줄에 올리기(100ms·400ms 뒤) → 테마 → 공유 → 80ms 안에 하위 메뉴로 → 오렌지 누르기 → 테마 줄 누르기 → 공유 누르기 → 키보드(⋮에서 ↓ → ↓ ↓ Esc ← ← Enter → ↓ ↑ End Home Esc, 이어서 ↓ Enter ↓ Enter, ↑ Enter) → 마우스로 연 뒤 ↓ → 하위 메뉴에서 Tab → 바깥 누르기. 터치: 테마 탭 → 오렌지 탭, 공유 탭(가짜 `navigator.share`로 성공·닫기·실패). 메뉴 화면 찍기 | 위 메뉴는 테마(`menuitem`, `aria-haspopup="menu"`·`aria-controls="themeMenu"`) → 페이지 공유, 두 줄 글자 시작 같음, ›는 줄 오른쪽 8px 안. ⋮ 누르면 테마 줄 포커스, 하위 메뉴 닫힘. 올리면 하위 메뉴가 위 메뉴 왼쪽 4px, 첫 줄이 테마 줄과 같은 높이, 포커스는 테마 줄, 테마 줄 옅은 배경. 공유에 올리면 100ms엔 열림·400ms엔 닫힘, 대각선으로 지나가면 유지. 오렌지 고르면 적용·모두 닫힘·포커스 ⋮. 테마 줄 누르면 고른 테마에 포커스. PC 공유: 클립보드 `https://k-iradio.dhal.kr/`, 알림 "페이지 주소를 복사했습니다", 테마 그대로, 포커스 ⋮. 키보드 14단계가 기대대로(하위 메뉴 안 ↓는 처음으로 돎, 하위 메뉴 Enter로 고름, ↑로 열면 공유). 마우스로 연 뒤 ↓면 하위 메뉴 닫힘. Tab·바깥 누르기는 모두 닫음. 390px 하위 메뉴 68~204px, 320px은 왼쪽 8px로 당겨 겹침. 터치는 `pointer: coarse`, 공유 창에 사이트 제목·대표 주소(복사·알림 없음), 닫기(AbortError)는 조용히, 실패면 복사 | 통과(2026-12-15, 33건). 테마 이름을 파랑·오렌지로 바꾼 뒤 다시 통과(33건) |
| TC-UI-59 | FR-15, NFR-04 | 헤드리스 Chrome으로 390px 터치(`hover: none`·`pointer: coarse`)와 1100px 마우스(`hover: hover`, §5.1): 보이는 라디오 전환 버튼을 보이는 라디오 재생 중 상태(`.is-video.is-on-air`)로 두고, 터치는 버튼을 누른 뒤 `:hover`가 남은 상태, 마우스는 이 버튼과 음소거 버튼에 올리기 | 터치: `:hover`가 남아도 강조색 `#0071e3`, 바탕 투명. 마우스: 보이는 라디오 버튼은 강조색에 옅은 바탕, 음소거 버튼은 본문색에 옅은 바탕 | 통과(2026-12-22. 고치기 전에는 터치 `:hover`와 마우스 올림 모두 본문색 `#1d1d1f`). 같은 날 강조색을 없애(04 ADR-33) 터치 뒤 색은 TC-UI-60 |
| TC-UI-60 | FR-20, FR-15, NFR-04 | 헤드리스 Chrome, 곡 정보를 켠 서버. `/api/song` 응답을 바꿔 끼워(곡 / `null` / 502): 390px 다크 터치·1100px 라이트·320px. 채널 고르기 전 → SBS 고릴라M 재생 → 지금 곡 보기 누름(곡) → 5초 뒤 다시 누름 → 11초 뒤 누름(`null`) → 누름(5초 안) → 11초 뒤(502) → 5초 안 누름. 이어서 곡을 받고 곡 줄 누름 → 넘긴 프로그램 줄 누름 → 곡 줄 누름 → 10초 안 지금 곡 보기 누름 → 곡 줄 누름 → 프로그램 쪽에 둔 채 시계를 3분 넘김 → 둘째 줄 누름. 곡 줄을 띄운 채 시계를 3분 넘김. 곡 줄을 띄운 채 KBS 1FM·YTN 재생, 고릴라M으로 돌아와 곡 줄을 띄운 채 정지, 10초 안에 다시 재생해 누름. 재생 영역 높이를 `ResizeObserver`로 기록. 도구 아이콘(지금 곡 보기·보이는 라디오)의 색. 폭 639·640·767·768px에서 글자와 채널명 칸. 곡 정보를 끈 서버(`FEATURE_SONG_INFO=off`)에서 아이콘 | 채널을 고르기 전에는 아이콘 없음. 곡 정보 채널을 재생 중이면 누를 수 있고, KBS 1FM·YTN·정지 상태는 비활성(흐림). 묻는 동안 둘째 줄이 흐린 "♪ 확인 중…", 아이콘 비활성. 곡이면 둘째 줄이 `♪ 제목 - 가수`. 5초 뒤 누름은 요청 없이 곡 줄 그대로, 11초 뒤는 요청 1번. `null`·502는 둘째 줄이 프로그램으로 돌아오고 알림 문구(07 §4), 10초 안 다시 누름은 요청 없이 같은 알림. 곡 줄을 누르면 요청 없이 프로그램(`.program-now`), 다시 누르면 요청 없이 같은 곡 줄, OS 미디어 제목도 따라 바뀜. 프로그램 쪽에서 10초 안 지금 곡 보기는 요청 없이 같은 곡 줄. 프로그램 쪽에 둔 채 3분이 지나면 보통 글자가 되고 눌러도 바뀌지 않음. 3분 뒤·정지하면 프로그램(또는 설명). 다른 채널에는 곡 줄이 따라가지 않음. 10초 안 다시 재생해 누르면 요청 없이 곡 줄. `/api/nowplaying` 요청은 재생 시작마다 1번(30초 주기 없음). 높이 변화 0(채널 고르기 전과 재생 중의 0.5px 차이는 이번 변경 전부터 있음). 도구 아이콘은 강조색이 아님(누를 수 있으면 `--muted`, 아니면 흐림), 터치로 누른 뒤에도 같음. 지금 곡 보기 아이콘은 음표 하나, 보이는 라디오의 영상 쪽(`.is-video`) 아이콘은 헤드폰. "지금 곡 보기" 글자는 768px부터, 그 미만은 아이콘만. 채널명 안 잘림. 곡 정보를 끈 서버에서는 아이콘이 없음. OS 미디어 제목이 곡 → 3분 뒤·곡 줄 누름 뒤 프로그램 | 통과(2026-12-23, 헤드리스 Chrome 95항목 모두 통과. 운영자가 휴대폰에서 아이콘·둘째 줄 전환 확인) |
| TC-UI-61 | FR-28 | 헤드리스 Chrome, 1100px 라이트·다크와 390px: 채널 고르기 전 → MBC FM4U → 서대문FM → AFN FM Humphreys → KBS부산 1라디오. 그림 간격은 캡처 픽셀로 잰다 | 고르기 전 숨김. FM4U는 목록 아이콘, `schedule.imbc.com/schedule.html?chcode=FM4U`, 툴팁 "MBC FM4U 편성표". 서대문FM·KBS부산은 지구본과 홈페이지. AFN은 숨김. `target="_blank"`·`rel="noopener"`, 화면 낭독기 ", 새 탭에서 열림". 채널명→복사, 복사→아이콘 그림 간격 10~11px | 통과(2026-12-23) |
| TC-UI-36 | FR-01 | 수도권·부산 KBS 묶음을 1100px(라이트·다크)과 390px에서 찍기 | 카드마다 이름 아래 설명(예: KBS 1FM "클래식FM · 클래식·국악", 지역 1FM도 같음), 배지와 겹치지 않음, 새 채널 KBS WORLD 다국어·English 표시. 지역 1FM 이름은 "KBS부산 1FM"(KBS 표기와 같게) | 통과(2026-12-14, 스크립트 오류 0) |

## 6. Cloudflare (TC-CF)

로컬 Worker는 실제 Cloudflare와 다음이 다르다: 외부 연결이 이 PC에서 바로 나간다(배포 후에는 Cloudflare 망), CPU 한도를 강제하지 않는다, KV·Rate Limiting은 로컬 흉내다. 그래서 배포 후 확인(TC-CF-08)을 따로 둔다.

| ID | 관련 | 절차 | 기대 결과 | 기준 결과 |
|---|---|---|---|---|
| TC-CF-01 | FR-21 | `npm run cf:dev` | 빌드(`npm run build`)가 먼저 돌고, 바인딩 `STREAM_CACHE`(KV)·`FRESH_LIMITER`(Rate Limit) 표시, `Ready on http://127.0.0.1:8787` | 통과(KV id 없이도 로컬 실행됨) |
| TC-CF-02 | FR-18, FR-21, FR-22 | 로컬 Worker에서 171개 채널 전부 `/api/stream/{id}` 요청 | 모두 200. `http://` 주소 채널 = 목록의 `httpOnly` 채널(28개) | 통과(2026-12-10: 200이 171개, https 143·http 28 일치) |
| TC-CF-03 | FR-17 | 로컬 Worker에서 `mbc-sfm`, `mbc-fm4u`, `mbc-chm`, `mbc-fm4u?bora=1` | 200, `https://*.imbc.com/` 주소 | 통과(고치기 전: 502 `TLS handshake failed`. 04 ADR-13의 HTTP 재시도로 해결) |
| TC-CF-04 | NFR-03, NFR-09 | TC-CF-02 뒤 로컬 KV 키 목록 확인(`/cdn-cgi/local/explorer/api/storage/kv/namespaces/STREAM_CACHE/keys`) | 해석기 채널 키(`{id}:radio`)에 만료 시각이 있음. 부산MBC 없음 | 통과(56개. AFN 만료 = 지금+12시간) |
| TC-CF-05 | NFR-08 | `kbs-2fm?bora=1&fresh=1`을 13번 연달아 | 10번까지 방송사 확인, 그 뒤는 보관된 결과. 로그에 `[fresh] IP별 한도 초과` | 통과(경고 3번, 모두 200) |
| TC-CF-06 | FR-05~FR-20 | 로컬 Worker에 기존 브라우저 시나리오 실행(TC-UI-01~30에 해당하는 스크립트) | Node 서버와 같은 결과 | 통과. 실패로 나온 4건은 기능 결함 아님: 스크립트 `click()` 복사(실제 클릭 방식으로 통과, TC-UI-14), KNN 복구(TC-UI-17 갱신), MBC 영상 채널 시간 의존 2건(TC-UI-27) |
| TC-CF-07 | NFR-09 | `npm run cf:check`(`wrangler deploy --dry-run`) | 설정 검증 통과, 바인딩 2개 인식 | 통과(Worker 42.77KiB, gzip 11.97KiB, 정적 파일 8개) |
| TC-CF-08 | FR-21, NFR-09 | 첫 배포 후(12 §8.4): ① 전체 채널 주소 요청 ② CBS 프로그램 정보·보이는 라디오와 Workers Logs의 CPU 시간 ③ 두 번째 배포 뒤 KV 네임스페이스가 하나인지 ④ `fresh=1` 13번 ⑤ 브랜치 push로 미리보기 주소 생성 ⑥ HTTPS 화면(TC-UI-31~33) | ① 방송사가 Cloudflare 접속을 막지 않음 ② 1102 오류 없음, CPU 10ms 이하 ③ 하나 ④ 한도 경고 ⑤ 미리보기 주소에서 동작 ⑥ 통과 | 부분 실시(2026-12-10 첫 배포, 데이터센터 LAX, 접속 위치는 한국): ① 첫 배포 **실패**: 200 131개, KBS 지역국 40개 502(KBS 본사 6개는 200) → 11 ISS-14, 04 ADR-14로 조치. 두 번째 배포: 200 130, 영상 없음 1, `DIRECT` 40, 실패 0, `http://` 28개 일치, 화면 재생은 TC-CF-09 통과 ② CBS 프로그램 정보 200(1102 없음). KBS 주소 요청 1건은 CPU 1ms, 전체 0.89초(Workers Logs 요청 이벤트의 `cpuTimeMs`·`wallTimeMs`). CBS의 CPU 시간은 확인 남음 ③ 통과: 첫 배포에서 `k-iradio-stream-cache`가 자동으로 만들어져 연결됐고, 배포 세 번 뒤에도 네임스페이스는 하나(Workers KV 목록). 첫날 사용량 읽기 198·쓰기 19(무료 한도 하루 10만·1,000) ④ 13번 모두 200(제한에 걸려도 200이라 응답으로는 구분 안 됨). 로그 확인 남음 ⑤ 미리보기 주소가 꺼져 있었음 → `wrangler.jsonc`에 `preview_urls: true`를 넣고 다시 확인 ⑥ 통과(12/12) |
| TC-CF-09 | FR-05, FR-21 | 서버가 KBS 지역국 주소를 받지 못할 때: 브라우저 시험에서 `/api/stream/kbs-1fm-busan`·`kbs-1radio-jeju` 응답을 502 + `direct`로 바꿔 놓고 재생(제주는 KBS 직접 조회도 실패시킴). 배포 후에는 배포 주소에서 KBS 지역 채널 재생 | 부산 KBS 1FM은 브라우저가 KBS API를 직접 불러 재생. 다른 채널에 들렀다 돌아오면 서버를 거치지 않음. 제주는 "스트림 주소를 가져오지 못했습니다". 서버가 주소를 주는 KBS 1FM은 브라우저가 KBS를 부르지 않음 | 통과. 로컬 Worker 6/6, 배포 주소 5/5(2026-12-10 두 번째 배포: 부산 KBS 1FM·제주 KBS 1라디오·대전 KBS 2라디오가 `/api/stream` 502 → KBS 직접 조회 200 → 재생, 다시 고르면 서버 요청 없음) |
| TC-CF-10 | FR-20, NFR-09 | 배포 후: `/api/stations`의 `features`, 배포 주소에서 KBS 1FM 재생 중 요청 | `features.nowPlaying=false`, 재생 중 `/api/nowplaying` 요청 없음(404), 재생 바 테마 메뉴 동작, "새 탭" 채널 28개·`/api/listen` 302 | 통과(2026-12-10, 커밋 72fb737. HTTPS 화면 16/16, 테마 15/15). 2026-12-14부터 프로그램 이름은 배포에서도 켬 → TC-CF-13 |
| TC-CF-11 | FR-21 | 자체 도메인 연결 후(12 §8.9): `curl -sI https://k-iradio.dhal.kr`, `npm run check:api -- https://k-iradio.dhal.kr`, 브라우저로 열어 재생. workers.dev 주소도 열기 | 200, 인증서 경고 없음, 채널 결과가 workers.dev와 같음, workers.dev 주소도 동작 | 통과(2026-12-11, 커밋 b6e5dc1. 네임서버 반영 13:34, push 후 13:40에 열림. HTTP/2 200, 인증서 Let's Encrypt 자동 발급. `check:api` 두 주소 모두 200 130·영상 없음 1·direct 40(LAX)·실패 0. HTTPS 화면 시험 16/16. 사전 점검: Origin을 새 주소로 둔 `npm run check`가 workers.dev 기준과 같음, CORS 불허 0) |
| TC-CF-13 | FR-20, NFR-09 | 배포 후: `/api/stations`의 `features`, 배포 주소에서 KBS 1FM·MBC FM4U 재생 | `features`가 `{"nowPlaying":true,"song":false}`, `hasNowPlaying` 153개(2026-12-15부터, 그 전 100개)·`hasSong` 0개, 재생 바에 프로그램 이름, 곡 줄 없음, `/api/nowplaying` 응답의 `song` null. 지역 MBC·지역민방·지역 CBS(예: `mbc-sfm-jeju`, `knn-powerfm`, `cbs-sfm-jeonbuk`)와 2026-12-15에 붙인 채널(예: `tbn-busan`, `febc-seoul`, `bbs-busan`, `kookbang`(POST), `arirang`(사이트 중계 주소), `tbs-fm`(http), `kugak-daejeon`, `mapofm`)도 프로그램이 오는지(해외 접속 차단 여부, R-24) | 배포 전 |
| TC-CF-14 | FR-20, NFR-09 | 배포 후(`FEATURE_SONG_INFO=on`): `/api/stations`의 `features`·`hasSong`, 배포 주소에서 `/api/song/{13개}`, `kbs-1fm`. Workers Logs의 `[song]` 오류 | `features`가 `{"nowPlaying":true,"song":true}`, `hasSong` 13개. 13개 모두 200(`song`은 글자 또는 `null`, Worker에서 방송사 4곳에 닿음), `kbs-1fm`은 404. `[song]` 오류 없음 | 미실시
| TC-CF-12 | — | 검색 노출 준비(12 §10): `curl https://k-iradio.dhal.kr/robots.txt`, `/sitemap.xml`, 헤드리스 Chrome으로 첫 화면의 제목·h1·canonical·JSON-LD 확인 | robots.txt에 `Sitemap:` 줄, sitemap.xml 200(XML), canonical이 `https://k-iradio.dhal.kr/`, JSON-LD가 읽힘, 스크립트 오류 없음 | 로컬 통과(2026-12-11: 제목·h1·canonical·JSON-LD(WebSite)·설명 100자, 오류 0). 배포 뒤 통과(2026-12-11: 1분 안에 반영, robots.txt는 Cloudflare 안내문 뒤에 우리 규칙·`Sitemap:` 줄, sitemap.xml 200, workers.dev에서도 canonical이 자체 도메인) |

## 7. 수동 확인 (TC-MAN)

| ID | 관련 | 절차 | 기대 결과 | 기준 결과 |
|---|---|---|---|---|
| TC-MAN-01 | FR-04 | 수도권 목록 확인 | 보이는 라디오 지원 채널에 "보이는", MBC 보이는 라디오에 "영상" 배지 | 통과(화면 캡처로 확인). 2026-12-14부터 MBC 보이는 라디오도 "보이는"(TC-UI-46). 2026-12-14부터 이름 첫 줄 오른쪽(TC-UI-48) |
| TC-MAN-02 | FR-07 | 볼륨을 바꾸고 새로고침 | 소리 크기 변화, 새로고침 후 같은 값 | 미실시 |
| TC-MAN-03 | FR-12 | 재생 중 OS 미디어 컨트롤 확인 | 채널명 표시, 미디어 키로 정지·재생 | 미실시 |
| TC-MAN-04 | FR-14 | "새 탭에서 재생" | 새 탭에 스트림이 열림(브라우저에 따라 내려받기) | 삭제(2026-12-14, FR-14 삭제) |
| TC-MAN-05 | NFR-01 | 새 PC 또는 빈 폴더에 복사 후 `npm install && npm start` | 정상 실행 | 미실시(개발 PC에서만 확인) |
| TC-MAN-06 | NFR-04 | OS를 다크 모드로 바꾸고 확인 | 다크 색상 적용, 글자 잘 보임 | 미실시 |
| TC-MAN-07 | NFR-04 | 창 폭을 400px 정도로 줄임 | 카드 2열 안팎, 재생 바 깨지지 않음 | 미실시 |
| TC-MAN-08 | NFR-06 | 키보드만으로 탭·채널 선택, 화면 낭독기로 상태 확인 | 모든 조작 가능, 상태 변화 낭독 | 미실시 |
| TC-MAN-09 | NFR-04 | Firefox, Safari에서 주요 채널 재생 | 재생 | 미실시 |
| TC-MAN-10 | FR-27 | 휴대폰(Android·iPhone)으로 배포 주소나 미리보기 주소를 열고 ⋮ → 페이지 공유 → 카카오톡으로 보내기 | OS 공유 창이 열리고, 받은 메시지에 대표 주소 `https://k-iradio.dhal.kr/` 링크. LAN `http://` 주소에서는 공유 창 없이 복사됨 | 미실시 |

"미실시" 항목은 다시 진행할 때 P6에서 반드시 실행한다.

## 8. 합격 기준

1. TC-STR-01 실패율이 10% 이하이고, 실패한 채널은 모두 이슈 목록(11)에 원인이 있다.
2. TC-API, TC-UI, TC-CF 케이스가 모두 통과한다.
3. TC-MAN 케이스를 모두 실행하고, 실패가 있으면 이슈로 등록해 과제 책임자가 수용 여부를 정한다.

## 9. 결함 처리 절차

```
발견 → 이슈 보고서 작성(templates/issue-report.md) → 11 목록에 ISS 번호로 등록
     → 원인 분석: 코드 결함 / 데이터(주소) 문제 / 방송사 쪽 문제 / 테스트 방법 문제
     → 조치 → 해당 테스트 케이스 재실행 → 결과 기록 → 종료
```

방송사 쪽 문제는 코드를 고치지 않고 "열림"으로 두고, 정기 점검(12 §3)에서 다시 확인한다.

## 10. 기준 구현 결과 요약

| 구분 | 결과 |
|---|---|
| 스트림 점검 | 성공 167 / 경고 2 / 실패 10 (179건) → 2026-12-09 재점검: 성공 166 / 경고 2 / 영상 없는 시간 3 / 실패 10 (MBC 표준FM·FM4U 보이는 라디오 2건 추가, 181건) |
| 스트림 점검(2026-12-10) | 성공 169 / 경고 2 / 영상 없는 시간 3 / 실패 7 (181건) |
| 스트림 점검(2026-12-11) | 성공 168 / 경고 2 / 영상 없는 시간 5 / 실패 6 (181건). BBS 대구 새 주소 반영 후. 실패 6은 11 ISS-02·03·04·07 → 점검 도구에 curl 재시도를 넣은 뒤 성공 172 / 경고 2 / 영상 없는 시간 3 / 실패 4(ISS-03·04·07). 안동MBC 2개는 "curl로 확인"으로 통과, 이 PC의 Chrome에서도 재생 |
| API 테스트 | 24개 중 23개 통과, 1개 미실시(TC-API-12) |
| 브라우저 시나리오 | 35개 중 33개 통과, 2개 미실시(TC-UI-24, TC-UI-28) |
| Cloudflare | 11개 중 10개 통과, 1개 부분 실시(TC-CF-08: 대시보드에서 볼 CBS CPU 시간·로그와 미리보기 주소 남음) |
| 수동 확인 | 9개 중 1개 통과, 8개 미실시 |
