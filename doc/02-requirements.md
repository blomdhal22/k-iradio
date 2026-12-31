# 02. 요구사항 정의서

> 문서 번호 DOC-02 · 버전 1.0 · 작성일 2026-12-09

우선순위는 **필수**(인수 조건에 포함)와 **선택**(있으면 좋음)으로 나눈다.

## 1. 기능 요구사항

### 채널 목록

| ID | 요구사항 | 우선순위 |
|---|---|---|
| FR-01 | 9개 권역(수도권, 부산·울산·경남, 대구·경북, 광주·전남, 전북, 대전·세종·충남, 충북, 강원, 제주)을 탭으로 보여 주고, 고른 권역의 채널만 표시한다. 전국 공통 채널은 모든 권역에 표시한다. 권역 탭은 스크롤해도 화면 위에, 재생 영역은 화면 아래에 늘 보인다(04 ADR-27). | 필수 |
| FR-02 | 채널을 방송사 그룹(KBS, MBC, SBS·지역민방 등)별로 묶어 보여 준다. | 필수 |
| FR-03 | 마지막으로 고른 권역을 기억해서 다음에 열 때 그 권역을 먼저 보여 준다. | 필수 |
| FR-04 | 보이는 라디오를 지원하는 채널과 영상 전용 채널에는 표시(배지)를 단다. | 선택 |

### 재생

| ID | 요구사항 | 우선순위 |
|---|---|---|
| FR-05 | 채널을 누르면 바로 재생한다. HLS(m3u8)와 MP3·AAC 직접 스트림을 모두 재생한다. | 필수 |
| FR-06 | 재생 바에서 재생·정지를 할 수 있다. 정지 후 다시 재생하면 현재 시점부터 듣는다(생방송). | 필수 |
| FR-07 | 볼륨을 조절할 수 있고, 볼륨 값을 기억한다. 볼륨은 이 페이지의 소리만 기기 음량 안에서 줄이고(100%가 방송 원래 크기이자 기본값), 슬라이더 위치가 귀에 들리는 크기와 맞게 한다(04 ADR-26). 스피커 아이콘을 누르면 음소거·해제한다(음소거는 기억하지 않는다). 폰 폭(480px 이하)과 페이지가 음량을 바꿀 수 없는 브라우저(아이폰·아이패드)에서는 슬라이더를 숨기고 음소거 버튼만 둔다(음량은 기기 버튼, 04 ADR-25). | 필수 |
| FR-08 | 현재 채널명과 상태(연결 중, 재생 중, 버퍼링 중, 정지됨, 오류)를 표시한다. | 필수 |
| FR-09 | 채널을 빠르게 연달아 바꿔도 마지막으로 고른 채널만 재생한다. | 필수 |
| FR-10 | 재생에 실패하면 새 주소로 한 번 자동 재시도하고, 그래도 실패하면 오류를 표시한다. | 필수 |
| FR-11 | (삭제, 2026-12-14 운영자 결정) 초기화하면 재생을 멈추고 아무 채널도 선택하지 않은 처음 상태로 돌아간다 — 멈춤은 정지 버튼과 같고 채널 선택을 지울 일이 없다. 멈춘 뒤에도 마지막 채널을 보여 준다(04 ADR-28). | - |
| FR-12 | OS 미디어 컨트롤(키보드 미디어 키, 잠금 화면)에 채널명과 지금 프로그램·곡을 표시하고 재생·정지를 연동한다. | 선택 |

### 부가 기능

| ID | 요구사항 | 우선순위 |
|---|---|---|
| FR-13 | 현재 스트림 URL을 클립보드에 복사한다(채널 이름 옆 복사 아이콘). | 필수 |
| FR-14 | (삭제, 2026-12-14 운영자 결정) 현재 스트림을 새 탭에서 연다 — 브라우저에 따라 m3u8을 내려받을 뿐이고 쓸 일이 없다. 다른 플레이어로 들을 때는 URL 복사(FR-13)를 쓴다. | - |
| FR-15 | 보이는 라디오를 지원하는 채널에서 영상과 일반 라디오를 오갈 수 있다. 전환 버튼은 음소거 왼쪽의 아이콘이고(640px 이상은 할 일 글자도 함께), 지원하지 않는 채널에서는 비활성(흐림)으로 둔다. 재생 중에는 지금 영상이 나오는지를 전환 버튼의 색과 비활성으로 표시한다(방송 정보와 같은 때 확인, FR-20). | 필수 |
| FR-16 | 영상 전용 채널(MBC 보이는 라디오)은 영상으로 재생한다. | 필수 |
| FR-20 | 재생 중에는 지금 방송 중인 프로그램 이름(과 진행자)을 채널명 아래에 보여 준다. 프로그램 이름은 재생을 시작할 때와 프로그램이 끝날 때 새로 받는다. 방송사가 곡 정보를 주는 13개 채널(MBC 표준FM·FM4U, SBS 3개, KBS 1·2·3라디오·2FM·한민족방송, CBS 서울 3개)은 재생 영역 오른쪽 아이콘 묶음의 "지금 곡 보기"를 누르면 지금 나오는 곡을 받아 그 줄에 3분 동안 보여 준다. 누를 때마다 새로 받고, 받은 뒤 3분 동안은 그 줄을 누를 때마다 곡과 프로그램 이름이 번갈아 보인다. 곡은 자동으로 묻지 않는다(04 ADR-33). 정보를 주지 않는 채널이나 정보를 받기 전에는 그 자리에 채널 설명을 보여, 채널을 바꿔도 재생 영역 높이가 바뀌지 않게 한다(04 ADR-29). 채널을 고르기 전에는 그 자리에 안내 문구를 둔다. 탭이 보이지 않는 동안은 갱신을 멈추고, 다시 보이면 바로 갱신한다. 기능 스위치 `FEATURE_NOW_PLAYING`(프로그램 이름)·`FEATURE_SONG_INFO`(곡 정보)로 끌 수 있다(로컬 Node·Cloudflare 배포 모두 둘 다 켬, 04 ADR-15·ADR-21·ADR-33). | 선택 |
| FR-25 | 재생 바의 상태 뒤에 채널의 송출 주파수를 흐린 글씨로 보여 준다(채널 목록에는 넣지 않는다). 2개까지는 모두, 3개 이상은 대표 하나와 개수(`외 N`)로 보이고, 한 줄에 안 들어가면 더 짧게 줄이다가 그래도 안 되면 숨긴다. 누르면 지역별 전체 목록을 알림으로, 마우스를 올리면 툴팁으로 보인다. 오류일 때는 숨긴다. 출처에서 확인한 값만 적고, 인터넷 전용 채널은 표시하지 않는다(04 ADR-25). 전국 채널이 아니면 채널이 속한 권역의 주파수만 적는다(04 ADR-30). | 선택 |

### 서버와 점검 도구

| ID | 요구사항 | 우선순위 |
|---|---|---|
| FR-17 | 토큰이 붙는 방송사(KBS, MBC 본사, SBS, EBS FM, AFN)는 방송사 API에서 주소를 받아 온다. 부산MBC는 날짜코드로 주소를 만든다. | 필수 |
| FR-18 | 채널 목록 API와 스트림 주소 API를 제공한다(05 문서). | 필수 |
| FR-19 | 전체 채널의 스트림이 실제로 재생 가능한지 한 번에 점검하는 명령을 제공한다. 특정 채널만 골라 점검할 수도 있다. | 필수 |

### 공개 배포 (2026-12-10 추가)

| ID | 요구사항 | 우선순위 |
|---|---|---|
| FR-21 | 도메인 없이 HTTPS 주소로 쓸 수 있게 Cloudflare Workers 무료 요금제에 배포한다. GitHub `main`에 push하면 자동으로 배포한다. 배포 전에 로컬에서 같은 Worker를 실행해 확인할 수 있다. 로컬 Node 실행 방법은 그대로 둔다. | 필수 |
| FR-22 | HTTPS 페이지에서 재생할 수 없는 http:// 전용 채널은 새 탭 아이콘(↗)으로 표시하고, 누르면 새 탭에서 방송사 주소를 연다(브라우저 내장 플레이어). 안내는 짧게 하고 URL 복사를 대안으로 둔다. http:// 페이지(로컬)에서는 그대로 재생한다. | 필수 |
| FR-23 | 위 막대의 화면 모드 버튼(⋮ 왼쪽)을 누르면 나오는 메뉴에서 라이트 모드·다크 모드·시스템 설정 중에 고른다. 버튼 아이콘은 고른 항목(해·달·반원)이다. 고른 적이 없으면 시스템 설정이고, OS 설정을 따른다. 고른 값은 기억하고, 새로고침할 때 다른 모드가 잠깐 보이지 않게 한다. (2026-12-31 좌우 슬라이드 스위치에서 바꿈) | 선택 |
| FR-24 | 매일 전체 채널을 자동으로 점검하고, 지난번과 달라진 것(새로 실패·복구)을 GitHub 이슈로 알린다. 고치는 일은 이슈 댓글로 AI(Claude)에 요청할 수 있고, 병합은 사람이 한다. | 선택 |
| FR-26 | 위 막대 맨 오른쪽 더 보기(⋮) 메뉴의 "테마 ›" 하위 메뉴에서 테마(색 묶음)를 파랑(기본)·오렌지 중에 고른다. 하위 메뉴는 마우스를 올리거나 누르면(터치) 열린다. 테마는 화면 모드(FR-23)와 따로 정하고, 화면 모드 버튼은 메뉴 밖에 둔다. 파랑 테마는 Apple 회색 바탕과 파랑 강조색, 세그먼트 모양 권역 탭이고 투명 처리는 더하지 않는다. 오렌지 테마는 이전 기본 색(베이지 바탕과 코랄 강조색, 알약 탭)이다. 글자 대비는 WCAG 기준(작은 글자 4.5)을 지킨다. 고른 값은 기억하고, 새로고침할 때 다른 테마가 잠깐 보이지 않게 한다. 메뉴는 키보드(화살표·Esc)와 화면 낭독기로 쓸 수 있다. (2026-12-15 추가) | 선택 |
| FR-27 | 더 보기(⋮) 메뉴의 "페이지 공유"로 사이트 대표 주소(`https://k-iradio.dhal.kr/`)를 알린다. 터치 기기는 OS 공유 창을 열고, 그 밖(PC)은 주소를 복사하고 알림을 띄운다. 공유 창을 그냥 닫으면 아무것도 하지 않고, 공유 창을 쓸 수 없거나 실패하면 복사한다. 채널별 주소는 없어 첫 화면을 공유한다(2026-12-24부터 채널·권역 페이지에서는 그 페이지 주소, FR-31). 스트림 URL 복사(FR-13)와는 다른 기능이다. (2026-12-15 추가) | 선택 |
| FR-28 | 재생 영역 채널명 옆(URL 복사 다음)에 그 채널의 라디오 편성표를 새 탭으로 여는 링크(목록 아이콘)를 둔다. 편성표가 없으면 방송사 공식 페이지(지구본)를 열고, 둘 다 없으면 숨긴다. 툴팁은 열리는 페이지 이름(예: "MBC FM4U 편성표", "KBS부산 홈페이지"). 편성표 주소에는 날짜를 넣지 않는다. (2026-12-23 추가) | 선택 |
| FR-29 | 더 보기(⋮) 메뉴의 "수면 타이머 ›" 하위 메뉴에서 5분·10분·15분·30분·1시간·1시간 30분·2시간 중에 고르면, 그 시간이 지난 뒤 재생을 멈춘다. 마지막 1분 동안 소리를 서서히 줄인다(페이지가 음량을 바꿀 수 없는 아이폰·아이패드는 줄이지 않고 정지). 켜져 있는 동안 남은 시간(분, 마지막 1분은 초)을 메뉴 줄과 재생 영역 상태 줄에 보인다. 재생 중(연결 중 포함)에만 켤 수 있고, 채널을 바꿔도 이어서 세며, 정지 버튼·오류로 멈추면 꺼진다. 저장하지 않는다. (2026-12-23 추가) | 선택 |
| FR-30 | PC 브라우저(Document Picture-in-Picture가 있는 Chrome·Edge·Firefox, HTTPS나 localhost)에서 재생 영역을 다른 창 위에 뜨는 작은 창으로 띄운다. 버튼은 볼륨 슬라이더 오른쪽이고 채널을 골랐을 때 보인다. 작은 창에서도 재생·정지, 지금 곡 보기, 보이는 라디오 전환(영상 포함), 음소거·볼륨이 그대로 되고, 큰 창에서 채널을 고르면 작은 창에서 재생한다. 작은 창을 닫으면(창 막대의 탭으로 돌아가기·닫기, 큰 창의 "여기로 되돌리기") 재생 영역이 제자리로 돌아온다. 띄우고 되돌릴 때 소리·영상이 끊기지 않는다. 휴대폰·Safari에는 이 기능이 없어 버튼을 두지 않는다. (2026-12-23 추가) | 선택 |
| FR-31 | 검색엔진이 채널·권역 이름으로 찾을 수 있게 채널마다 `/ch/{id}`, 수도권 밖 권역마다 `/region/{id}` 주소를 둔다. 열면 화면은 첫 화면과 같고, 그 권역 탭이 골라져 있으며, 채널 주소는 그 채널이 재생 영역에 골라진 채로 열린다(▶를 누르면 재생, 자동 재생은 하지 않음). 페이지마다 제목·설명·대표 주소가 다르고, 처음 받는 HTML에 그 권역의 탭과 채널 목록이 들어 있다. 권역 탭은 권역 주소로, 채널 카드는 채널 주소로 가는 링크이고, 그냥 누르면 지금처럼 이동 없이 목록을 바꾸거나 재생한다. sitemap에 모든 주소를 넣는다. (2026-12-24 추가) | 선택 |
| FR-32 | 홈 화면·작업 표시줄에 앱처럼 설치할 수 있게 한다. 브라우저가 설치할 수 있다고 알리면(PC·Android의 Chrome·Edge 등) 더 보기(⋮) 메뉴에 "앱 설치" 줄이 나오고, 누르면 브라우저의 설치 창이 뜬다. 아이폰·아이패드에서는 "홈 화면에 추가" 줄을 누르면 방법을 안내한다. 삼성 인터넷에서는 "앱 설치" 줄을 누르면 Chrome에서 설치하라고 안내한다. 이미 앱으로 열었거나 설치할 수 없는 브라우저에서는 줄이 없다. 오프라인 기능은 두지 않는다. (2026-12-28 추가) | 선택 |
| FR-33 | 재생 영역의 채널명과 둘째 줄(곡·프로그램·설명)이 칸보다 길면 왼쪽으로 흘려 끝까지 보여 준 뒤 되돌아온다. 다 들어가면 흐르지 않는다. 기기에서 "움직임 줄이기"를 켰으면 흐르지 않고 끝만 흐리게 한다. (2026-12-28 추가) | 선택 |
| FR-34 | 더 보기(⋮) 메뉴 맨 아래 "k-iradio 정보"를 누르면 작은 창에 버전과 배포 날짜, 버전 기록·프로젝트 홈페이지·문제 신고 링크(새 탭), 비공식 안내를 보인다. 창을 열어도 재생은 이어진다. (2026-12-31 추가) | 선택 |

## 2. 비기능 요구사항

| ID | 구분 | 요구사항 | 우선순위 |
|---|---|---|---|
| NFR-01 | 설치·실행 | `npm install && npm start`로 실행한다. 따로 실행할 빌드 과정이 없고, 실행 의존성은 hls.js 하나로 제한한다(배포 도구 wrangler는 개발 의존성, hls.js 복사는 `npm install` 때 자동). | 필수 |
| NFR-02 | 보안 | 기본으로 127.0.0.1에만 바인딩한다. 정적 파일 요청에서 `public/` 밖으로의 경로 탈출을 막는다. GET·HEAD 외 메서드는 거부한다. | 필수 |
| NFR-03 | 성능 | 토큰 주소를 캐시해서 방송사 API 호출을 줄인다(주소의 만료 시각에 맞춰 최대 12시간). 방송사 API 호출에는 타임아웃을 둔다. | 필수 |
| NFR-04 | 호환성 | 최신 Chrome·Edge·Firefox(hls.js 사용)와 Safari(네이티브 HLS)에서 동작한다. 라이트·다크 모드(직접 고르거나 OS 설정을 따름, FR-23), 두 테마(파랑·오렌지, FR-26)와 좁은 화면(모바일)을 지원한다. | 필수 |
| NFR-05 | 유지보수성 | 채널 주소는 한 파일(`src/stations.js`)에 모아 두어, 주소가 바뀌면 데이터만 고치면 되게 한다. | 필수 |
| NFR-06 | 접근성 | 버튼에 상태(`aria-pressed`, `aria-current`, `aria-label`)를 제공하고, 재생 상태 변화는 화면 낭독기가 읽게 한다(`aria-live`). | 선택 |
| NFR-07 | 법적 | 원본 사이트의 코드를 복사하지 않는다. 개인 청취용으로만 쓴다. 스트림을 중계하지 않는다. | 필수 |
| NFR-08 | 남용 방지 | 캐시를 건너뛰는 `fresh=1`은 채널마다 1분에 한 번만 방송사 API를 부르고, 배포 환경에서는 IP마다 1분에 10번까지만 받아 준다. 제한에 걸리면 오류 대신 보관된 주소를 준다. | 필수 |
| NFR-09 | 운영 비용 | Cloudflare 무료 요금제 한도 안에서 동작한다. 정적 파일은 Worker를 거치지 않게 하고, KV 쓰기는 하루 1,000번 안쪽(설계상 최대 약 260번)으로 한다. KV가 실패해도 서비스는 계속된다. 곡 정보는 사용자가 버튼을 누를 때만 묻고(같은 채널은 10초에 한 번까지), 프로그램 이름은 프로그램이 끝날 때만 묻는다(FR-20, 04 ADR-15·ADR-21·ADR-33). | 필수 |

## 3. 범위 제외 요구사항

[01 과제 정의서](01-project-charter.md)의 "제외" 표를 따른다. 제외 항목을 다시 범위에 넣으려면 과제 책임자의 승인을 받고 이 문서에 ID를 붙여 추가한다.

## 4. 요구사항 추적표

| 요구사항 | 설계 | 구현 | 테스트 |
|---|---|---|---|
| FR-01 | 06 §1, 07 §1·§2, 04 ADR-27 | `src/regions.js`, `public/app.js` `renderChannels`·`selectRegion`, `public/style.css` `.topbar`·`.player` | TC-API-01, TC-UI-01, TC-UI-49 |
| FR-02 | 06 §3, 07 §2 | `public/app.js` `renderChannels` | TC-UI-01 |
| FR-03 | 06 §8, 07 §4 | `public/app.js` `selectRegion`, `init` | TC-UI-19 |
| FR-04 | 07 §2 | `public/app.js` `renderChannels` | TC-MAN-01, TC-UI-48 |
| FR-05 | 04 §3, 07 §5 | `public/app.js` `playUrl` | TC-UI-02~08, TC-UI-15, TC-UI-16, TC-UI-18 |
| FR-06 | 07 §3 | `public/app.js` `stop`, `toggleBtn` | TC-UI-10, TC-UI-11 |
| FR-07 | 07 §2·§4, 04 ADR-26 | `public/app.js` `applyVolume`·`volumeGain`·`CAN_SET_VOLUME`, `volume`·`muteBtn` 이벤트 | TC-MAN-02, TC-UI-30, TC-UI-35, TC-UI-44, TC-UI-47 |
| FR-08 | 07 §3 | `public/app.js` `setPhase` | TC-UI-02~08 |
| FR-09 | 04 §6, 07 §4 | `public/app.js` `state.seq` | TC-UI-09 |
| FR-10 | 04 §6 | `public/app.js` `tune`의 재시도, `src/api.js` `streamUrl`의 `fresh` | TC-UI-17, TC-API-05, TC-API-19 |
| FR-11 | - | (삭제) | TC-UI-20(삭제) |
| FR-12 | 07 §6 | `public/app.js` `setupMediaSession`·`updateMediaSession` | TC-UI-66, TC-MAN-03 |
| FR-13 | 07 §2·§4, 04 ADR-28 | `public/app.js` `copyText` | TC-UI-14, TC-UI-50 |
| FR-14 | - | (삭제) | TC-MAN-04(삭제) |
| FR-15 | 06 §6, 07 §2·§4, 05 §3, 04 ADR-22 | `src/stations.js` `bora`, `src/resolvers.js` `resolveVideoSource`·`cbsBora`·`mbcBora`, `src/api.js` `boraOnAir`, `public/app.js` `boraBtn`·`renderBoraButton` | TC-UI-12, TC-UI-13, TC-UI-22, TC-UI-24, TC-UI-27, TC-UI-38, TC-UI-42, TC-UI-46, TC-API-06, TC-API-07, TC-API-14, TC-API-26, TC-API-29, TC-UI-50, TC-UI-55 |
| FR-16 | 06 §6 | `src/stations.js` `video`, `src/resolvers.js` `mbcBora`·`mbcCurrentBora` | TC-STR-01, TC-UI-23, TC-UI-27 |
| FR-17 | 06 §5 | `src/resolvers.js` | TC-API-03, TC-API-04, TC-STR-01 |
| FR-18 | 05 | `src/api.js`, `server.js`, `src/worker.js` | TC-API-01~09, TC-API-12, TC-API-21, TC-CF-02 |
| FR-19 | 10 §3 | `scripts/check-streams.js` | TC-STR-01, TC-STR-02 |
| FR-20 | 03 §2.11, 05 §3·§3.1, 06 §10·§10.1, 07 §2·§4·§6, 04 ADR-15·ADR-21·ADR-29·ADR-33 | `src/nowplaying.js`, `src/song.js`, `src/schedule.js`, `src/api.js` `handleNowPlaying`·`handleSong`, `public/app.js` `startNowPlaying`·`renderNowPlaying`·`checkSong` | TC-API-43, TC-UI-60, TC-CF-14, TC-API-15~17, TC-API-27·28·29·30, TC-API-33~37, TC-UI-40·41·42·43, TC-UI-25, TC-UI-26, TC-UI-28, TC-UI-29, TC-UI-37, TC-API-23, TC-API-25, TC-CF-10, TC-CF-13, TC-UI-51, TC-UI-56 |
| FR-21 | 04 §1.1·ADR-09·ADR-10, 12 §8 | `wrangler.jsonc`, `src/worker.js`, `src/api.js`, `scripts/build-assets.js` | TC-CF-01~08 |
| FR-22 | 04 ADR-11, 05 §1, 07 §2·§3·§4 | `src/api.js` `httpOnly`, `public/app.js` `HTTPS_PAGE`·`renderChannels`·`tune` | TC-UI-31~33, TC-UI-48, TC-CF-02 |
| FR-23 | 07 §2·§4·§7, 04 ADR-16, 06 §8 | `public/index.html` `<head>` 스크립트·`#themeBtn`·`#modeMenu`, `public/style.css` `data-theme`·`.mode-btn`, `public/app.js` `applyTheme`·`bindModeMenu` | TC-UI-34, TC-UI-71 |
| FR-24 | 04 ADR-17, 12 §3·§9 | `.github/workflows/stream-check.yml`·`claude.yml`, `scripts/check-streams.js` `--retry`·`--json`, `scripts/check-report.js` | TC-STR-03~07 |
| FR-25 | 04 ADR-25·ADR-30, 05 §1, 06 §2, 07 §2·§7 | `src/freq.js` `AREA_REGION`, `src/stations.js` `withFreq`, `public/app.js` `renderFreq`·`freqTexts` | TC-API-31, TC-API-32, TC-UI-44, TC-UI-45, TC-UI-52 |
| FR-26 | 07 §2·§4·§7·§8, 04 ADR-31·ADR-32, 06 §8 | `public/index.html` `<head>` 스크립트·`#moreBtn`·`#moreMenu`·`#themeItem`·`#themeMenu`, `public/style.css` `data-skin`·`--accent-line`·`--accent-ink`·`.more-menu`·`.sub-menu`, `public/app.js` `applySkin`·`bindMoreMenu`·`openSubmenu`·`placeSubmenu` | TC-UI-57, TC-UI-58 |
| FR-27 | 07 §2·§4·§8, 04 ADR-32 | `public/index.html` `#shareItem`·canonical, `public/app.js` `SHARE_URL`·`sharePage`·`copyText` | TC-UI-58, TC-MAN-10 |
| FR-28 | 03 §2.12·§2.13, 04 ADR-34·ADR-35, 05 §1, 06 §2, 07 §1·§2 | `src/stations.js` `home`·`timetable`, `src/api.js` `stationList`, `public/index.html` `#homeLink`, `public/app.js` `updateControls`, `public/style.css` `.home-link` | TC-API-44, TC-UI-61 |
| FR-29 | 07 §1·§2·§3·§4·§7·§8, 04 ADR-36 | `public/index.html` `#sleepItem`·`#sleepMenu`·`#sleepChip`, `public/style.css` `.now-sleep`·`.menu-value`·`aria-disabled`, `public/app.js` `setSleep`·`sleepTick`·`clearSleep`·`renderSleep`·`renderFreq`·`mediaGain`·`SUBMENUS` | TC-UI-62, TC-MAN-11 |
| FR-30 | 07 §1·§2·§4·§7·§8, 04 ADR-37 | `public/index.html` `#player`·`#pipBtn`·`#pipNote`·`#audio`(재생 영역 밖), `public/style.css` `.pip-btn`·`.pip-note`·`:root.is-pip`, `public/app.js` `openPip`·`closedPip`·`fitPip`·`pipHeight`·`syncPipRoot`·`pageHidden` | TC-UI-63, TC-MAN-12 |
| FR-31 | 04 ADR-38, 05 §5, 07 §1·§2·§4·§8, 12 §10 | `scripts/build-pages.js`, `public/index.html` `data-page-*`·`build:` 표시, `server.js` `handleStatic`, `public/app.js` `PAGE`·`init`·`renderTabs`·`renderChannels`·`opensElsewhere`, `public/style.css` `data-list-wait`·`.regions a` | TC-API-45, TC-UI-64, TC-CF-15 |
| FR-32 | 04 ADR-40, 07 §2·§4 | `public/manifest.webmanifest`, `public/icons/`, `public/index.html` `#installItem`·`#addHomeItem`, `public/app.js` `bindInstall`·`installApp`·`itemsOf`, `server.js` `MIME` | TC-API-47, TC-UI-65, TC-CF-17, TC-MAN-14 |
| FR-33 | 04 ADR-41, 07 §2·§7·§8 | `public/app.js` `setTicker`·`fitTicker`·`setLineButton`, `public/style.css` `.is-ticking`·`@keyframes tick` | TC-UI-67, TC-MAN-15 |
| FR-34 | 04 ADR-42, 07 §2·§4, 12 §8.6 | `public/index.html` `#aboutItem`·`#aboutDialog`, `public/style.css` `.about`, `public/app.js` `bindAbout`, `scripts/build-pages.js` `versionText` | TC-API-48, TC-UI-72 |
| NFR-01 | 04 §4 | `package.json` | TC-MAN-05 |
| NFR-02 | 04 §7 | `server.js` `handleStatic`, `HOST` | TC-API-10, TC-API-11, TC-API-13 |
| NFR-03 | 06 §7 | `src/cache.js`, `src/resolvers.js` `TIMEOUT_MS`·`cacheTtlMs`, `src/worker.js` `kvStore` | TC-API-05, TC-API-18, TC-API-20, TC-CF-04 |
| NFR-04 | 07 §7 | `public/style.css` | TC-MAN-06, TC-MAN-07, TC-MAN-09 |
| NFR-05 | 06 §2 | `src/stations.js` | 12 문서 절차 |
| NFR-06 | 07 §8 | `public/index.html`, `public/app.js` | TC-MAN-08 |
| NFR-07 | 03 §5 | 전체 | 코드 검토 |
| NFR-08 | 04 ADR-12, 05 §2 | `src/api.js` `FRESH_MIN_INTERVAL_MS`, `src/worker.js` `allowFresh`, `wrangler.jsonc` `ratelimits` | TC-API-19, TC-CF-05 |
| NFR-09 | 04 §1.1·ADR-09·ADR-12, 06 §7 | `wrangler.jsonc` `assets`, `src/worker.js` `kvStore` | TC-CF-04, TC-CF-07, TC-CF-08 |
