# 03. 사전 조사 보고서

> 문서 번호 DOC-03 · 버전 1.0 · 작성일 2026-12-09 · 조사·검증일 2026-12-08

설계 전에 반드시 확인해야 할 내용을 정리한다. 특히 **§4 CORS 검증 결과에 따라 아키텍처가 정해진다.**
조사 결과는 시간이 지나면 달라질 수 있으니, 다시 시작할 때는 §7의 검증 명령으로 다시 확인한다.

## 1. 원본 사이트 분석

조사 대상: https://radio.bsod.kr, 소스 https://github.com/BSofDeath/radio.bsod.kr

| 항목 | 내용 |
|---|---|
| 호스팅 | Cloudflare Pages(정적 파일) + Pages Functions(서버리스 함수) |
| 주소 API | `GET /api/url?stn=&ch=&city=&bora=` → `{ "url": "..." }` |
| 토큰 주소 캐시 | Workers KV에 최대 12시간 저장 |
| 재생 | hls.js(CDN), HLS가 아니면 `<audio>`/`<video>`에 직접 지정 |
| 채널 지정 방식 | 방송사(`stn`) + 채널(`ch`) + 지역(`city`) 조합. 같은 키에 다른 브랜드가 묶임(예: KNN 러브FM이 `stn=sbs`) |
| 화면 기능 | 권역 선택(드롭다운), 현재 채널, 초기화, URL 복사, 보이는 라디오 전환, 새 탭 재생, VLC 배치파일 저장 |
| 채널 수 | 9개 권역, 220여 개(공동체FM 27개 포함) |

## 2. 방송사별 스트림 주소 취득 방식

| 방송사 | 방식 | 세부 |
|---|---|---|
| KBS(본사·지역국) | 주소 발급 API(JSON) | `https://cfpwwwapi.kbs.co.kr/api/v1/landing/live/channel_code/{코드}` → `channel_item[0].service_url`. `channel_item[1]`은 보이는 라디오. 지역국 코드는 `{지역}_{채널}`(예: KBS부산 음악FM `10_24`). 원본은 별도 프록시를 거치지만, 이 PC에서는 직접 호출이 가능했다. |
| MBC 본사 | 주소 발급 API(텍스트) | `https://sminiplay.imbc.com/aacplay.ashx?agent=webapp&channel={sfm\|mfm\|chm}` 응답 본문 전체가 URL |
| MBC 보이는 라디오 | 영상 편성 API + 채널별 주소 API(JSONP) | ① `https://miniapi.imbc.com/bora/currentschedule` → 지금 영상이 나가는 채널(`표준FM`·`FM4U`)과 `BroadCastID`, `StartTime` ② `https://nminiplay.imbc.com/channelboraplay.ashx?agent=webapp&channel={sfm\|mfm}&bid={BroadCastID}&startTime={HHMM}` 응답의 `"BoraURL"`. 영상이 없으면 빈 문자열. **원본이 쓰는 `sminiplay.imbc.com/boraplay.ashx`는 채널 구분 없는 옛 주소를 주고, 그 주소는 500을 낸다**(2026-12-09 MBC mini 웹앱 `miniwebapp.imbc.com` 코드에서 확인) |
| 부산MBC | 날짜코드로 직접 생성 | `https://brook.bsmbc.com/live/BusanMBC_{AM\|FM}_onairstream.{날짜코드}/playlist.m3u8`. 날짜코드는 KST 오늘 날짜 `yymmdd`의 각 숫자를 바꾼 것(0→q 1→h 2→s 3→a 4→g 5→b 6→j 7→c 8→p 9→d). 예: 261208 → `sjhsqp` |
| SBS | 주소 발급 API(텍스트) | `https://apis.sbs.co.kr/play-api/1.0/livestream/{경로}?protocol=hls&ssl=Y`. 러브FM `lovepc/lovefm`, 파워FM `powerpc/powerfm`, 고릴라디오M `sbsdmbpc/sbsdmb`, 보이는 라디오 `visuallove/visuallove4`·`visualpower/visualpower4`. **원본 README 표에는 러브FM·파워FM 경로가 서로 바뀌어 적혀 있다(원본 코드는 맞음).** |
| EBS FM | 웹 페이지에서 추출 | `https://www.ebs.co.kr/onair?channelCodeString=radio` HTML 안의 `https://liveotu.ebs.co.kr/...` 서명 URL. 실패하면 고정 주소 사용 |
| AFN | StreamTheWorld API(XML) | `https://playerservices.streamtheworld.com/api/livestream?station={스테이션}&transports=http%2Chls&version=1.10`. 응답의 `<mountpoint>`마다 서버(`<ip>`)와 마운트 이름(`<mount>`)이 있다. **마운트 이름이 방송마다 다르다**(Humphreys `AFNP_OSN`=MP3, Daegu `AFNP_DGUAAC`=AAC). 원본처럼 `{스테이션}AAC.aac`로 고정하면 2곳이 403이 된다. |
| WBS | 고정 Icecast 스트림 | `audio/mpeg`(MP3 128kbps). HLS 아님 |
| 그 외 | 고정 HLS 주소 | CBS, TBN, YTN, TBS, OBS, iFM, 국악방송, 국방FM, 지역 MBC·지역민방, 종교방송 등 |

### 2.1 프로그램·곡 정보 API (2026-12-09 조사)

| 방송사 | API | 주는 것 |
|---|---|---|
| KBS(본사·지역국) | `https://static.api.kbs.co.kr/mediafactory/v1/schedule/onair_now?rtype=json&local_station_code={00\|지역}&channel_code={21~26}` | `program_title`, `program_actor`(진행자), `service_start_time`·`service_end_time`(`HHMMSSff`). 지역국 코드는 KBS 주소 코드의 앞부분(부산 10 등). 지역 편성이 없는 시간은 본사 프로그램을 준다 |
| MBC 본사 | `https://miniapi.imbc.com/Schedule/schedulelist` | 주간 편성(채널 `STFM`·`FM4U`·`CHAM`, 요일 `LiveDays`, `StartTime`·`EndTime` `HHMM`, `ProgramTitle`). 진행자 필드 없음 |
| MBC 본사 | `https://miniapi.imbc.com/music/somitem?rtype=jsonp` | 채널별 방금 나온 곡 `SomItem`(`♬제목 - 가수`)과 등록 시각 `RegDate`. 표준FM·FM4U만 |
| SBS | `https://apis.sbs.co.kr/play-api/1.0/onair/channel/{S07\|S08\|S19}?v_type=2&platform=pcweb&protocol=hls&ssl=Y` | `onair.info.title`, `starttime`·`endtime`. `guest_name`은 그날 출연자다(예: 박소현의 러브게임에 `박소라, 유영우`, 2026-12-14 SBS 라디오 페이지와 대조). 진행자 필드는 없다. S07 파워FM, S08 러브FM, S19 고릴라디오M |
| CBS | `POST https://www.cbs.co.kr/schedule/all/ajax` | 하루 편성(`fm`·`musicfm`·`joy4u`·`tv`)의 `name`, `startTime`·`endTime`, `visibleRadio`·`visibleRadioUrl` |
| AFN | `https://np.tritondigital.com/public/nowplaying?mountName=...` | 응답은 오지만 비어 있음 |
| WBS(Icecast) | `Icy-MetaData: 1` 요청 | `StreamTitle`이 비어 있음 |

곡 정보는 MBC만 준다. KBS·SBS·CBS는 프로그램 이름까지만 확인했다. → 2026-12-22 KBS·SBS·CBS의 곡 정보도 찾았다(§2.11).

### 2.2 지역 MBC 라디오 편성표 (2026-12-14 조사)

지역 MBC 16곳은 각자 다른 회사라 MBC 본사 API(`miniapi.imbc.com`, MBC mini)에 없다. 각 홈페이지의 라디오 편성표를 확인했다. 쓸 수 있는 곳은 모두 서버가 만든 HTML이고(JSON API 없음), 시작 시각만 있으며 본사 중계 프로그램까지 들어 있다.

| 방송사 | 편성표 | 판정 |
|---|---|---|
| 제주·여수·대전·광주·목포 | 같은 CMS. 날짜별 HTML(예: `https://jejumbc.com/FMTimetable/FM/{YYYY-MM-DD}`), 05:00~다음 날 05:00. 광주·목포는 이번 주(일요일)까지만 있다 | 사용 |
| 포항 | 날짜별 HTML 표(`scheduler_fm?date=`), 진행자 있음. `curl` UA는 403 | 사용 |
| 강원영동 | 요일별 HTML 표(`cp_depart?g=am\|fm&d=1~7`), 00:00~24:00. 제목이 줄여져 있다 | 사용 |
| 춘천 | 날짜별 HTML(`guide2/channel/radio2\|radio/date/{날짜}`), 시각 `HH시 MM분`. 심야(02~05시)가 빠져 있고 진행자 이름이 오래된 곳이 있다 | 사용 |
| 원주 | 손으로 고치는 주간 표. 오후 시각이 오전·오후 없이 `01:00`…로 적혀 있고 정확도가 의심된다 | 쓰지 않음 |
| 부산 | 반기 기본 편성표 PDF | 불가 |
| 울산·경남·대구·안동·충북 | 주간 편성표 이미지(JPG) | 불가 |
| 전주 | 주간 이미지. 온에어 페이지의 `bgSchedule`에 일부 지역 프로그램만 있다 | 불가 |

### 2.3 SBS 라디오와 지역민방 편성표 (2026-12-14 조사)

SBS 라디오 페이지(`https://www.sbs.co.kr/radio`)의 채널은 파워FM·러브FM·고릴라M 3개다. 편성은 `https://static.apis.sbs.co.kr/radio-api/gorealra/1.0/main/section/common`(`schedule.power`·`love`·`dmb`), 보이는 라디오 편성은 `…/onair/bora/today`가 준다. 지금 쓰는 온에어 API와 프로그램·시각이 같았다.

지역민방 9곳은 SBS 본사 편성에 지역 프로그램을 섞으므로 각자의 편성표를 읽어야 한다. 모두 SBS 중계를 포함한 하루 전체를 준다.

| 방송사 | 편성표 | 판정 |
|---|---|---|
| KNN 파워FM·러브FM | 편성 서버 JSON `http://bis.knn.co.kr/out/BpSchDayListActionM.do?apiYn=Y&searchConChId={00002\|00004}&searchConSchDt={YYYYMMDD}`. 날짜별, 05:00~29:00, 끝 시각 있음, 제목은 URL 인코딩. HTTP만 된다. 러브FM은 03:00~05:00이 비어 있다 | 사용 |
| TBC 드림FM | 날짜별 HTML `https://www.tbc.co.kr/schedule/?mid=7_181&sYear=&sMonth=&sDate=`(0 없는 숫자), 05:00~28:00. 같은 형식의 편성 서버 JSON은 IP 주소·HTTP라 쓰지 않는다 | 사용 |
| KBC 마이FM | 한 주 HTML `https://www.ikbc.co.kr/schedule/fm?date={YYYYMMDD}`, 05:00~28:00. 제목이 줄여져 있다(`두시탈출`). `계획정파`(쉬는 시간)가 있다. `curl` UA는 403 | 사용 |
| UBC 그린FM | JSON `https://www.ubc.co.kr/api/broadcast/schedule/?type=RADIO&date={YYYYMMDD}`, 00:00~24:00, 끝 시각 있음. 날짜를 받지만 실제로는 월~토·일요일 고정표 | 사용 |
| TJB 파워FM | 오늘만 HTML `https://www.tjb.co.kr/sub0502`, 30분 단위 `(N부)`. 자정 뒤 시각이 `00:00`·`25:00`·`02:00`처럼 섞여 있다 | 사용 |
| CJB 조이FM | JSON `https://www.cjb.co.kr/base/php/onair_ajax.php?mod=radio&moveDate={YYYY-MM-DD}`, 05:00~29:00, 끝 시각 있음. 주말 자료가 평일과 같다(확인 못 함). 빈 UA·`curl` UA는 403 | 사용 |
| JIBS 뉴파워FM | JSON `https://media.jibs.co.kr/api/v1/live/schedule?work_date={YYYY-MM-DD}&lch_id=2`, 05:00~다음 날 05:00, 끝 시각·지역 표시 있음 | 사용 |
| JTV 매직FM | 월~금·토·일 세 칸짜리 고정 HTML 표. 날짜별 자료 주소는 비어 있다 | 쓰지 않음 |
| G1 프레쉬FM | 손으로 만든 주간 HTML 표(`rowspan`, 주석 처리된 옛 줄). 날짜와 무관 | 쓰지 않음 |

### 2.4 EBS 라디오 (2026-12-14 조사)

- **채널**: EBS 라디오 페이지(`https://5dang.ebs.co.kr/radio/home`)의 채널은 `EBS FM`과 `반디 외국어 전문` 2개다. 페이지 소스에 남은 옛 채널(외국어2 `bandibook`, 책 읽어주는 라디오 `fmbook`)의 스트림은 404다.
- **EBS FM 스트림은 영상뿐이다.** 온에어 페이지의 `liveotu.ebs.co.kr/fm/fm.smil/playlist.m3u8`(서명 주소)는 1280×720 2Mbps, 720×400 1Mbps, 640×360 0.5Mbps 영상이고, 대체 주소 `ebsonair.ebs.co.kr/fmradiofamilypc/familypc1m`도 640×360 영상이다. 소리 전용 주소는 찾지 못했다. EBS 페이지의 "보이는 라디오" 팝업(`/radio/bandi/radiovision`)도 같은 주소를 쓴다.
- **편성**: `GET https://5dang.ebs.co.kr/onair/scheduleNew.json?channelCodeString={RADIO|IRADIO}&mode=newlist` → `nowProgram`(제목, `start`·`end`, 진행자 `chrctNm`)과 그날 전체 `program`(`onairDate`, `start`·`end`, `title`). 날짜 인자는 없고 오늘(05:00 시작) 목록만 준다. EBS FM은 `정파1`~`정파3`(02:01~04:46)이 있고, 반디는 18분 강좌 + 2분 `라디오 캠페인` 단위이며 01:00에 끝난다.

### 2.5 CBS 라디오 (2026-12-14 조사)

- **본사**: CBS 온에어 페이지(`https://www.cbs.co.kr/onair/tv`)의 라디오는 표준FM 98.1, 음악FM 93.9, JOY4U 3개이고, 플레이어 주소가 우리 주소와 같다. 하루 편성 `POST /schedule/all/ajax`(`fm`·`musicfm`·`joy4u`·`tv`)에서 보이는 라디오(`visibleRadio`)가 있는 채널은 표준FM뿐이다. 이 API는 본사만 준다.
- **지역국 편성**: 지역 CBS 13곳의 편성표 페이지(`/weekly_schedule` 등)는 CBS 앱 API를 부른다.
  - `GET https://appradio.cbs.co.kr/51/GetInfo_ProgSchedule.asp?station={번호}&ch={1 표준FM|0 음악FM}&fetchDate={YYYY-MM-DD}` → `ProgSchedule[{ pname, start, end }]`. 시각은 정수 HHMM(`153` = 01:53), 하루는 00:00~`2359`, 끝 시각 있음, 서울 중계 포함. 날짜 형식이 다르면 500. 지금 프로그램만은 `GetInfo_progNow.asp?station=&ch=`.
  - 지역국 번호(각 사이트 JS와 지역 프로그램으로 확인): 0 서울, 1 대구, 2 부산, 3 광주, 4 전북, 5 충북, 6 강원(춘천), 7 대전, 8 포항, 9 경남, 10 제주, 11 강원영동(남은 번호와 프로그램으로 추정), 12 전남, 13 울산. 음악FM(`ch=0`)은 서울·대구·부산·광주만 있다.
  - 대부분 요일별 고정표다(같은 요일은 날짜가 달라도 같다). 특집이 들어간 날도 있다(부산 음악FM 12-25 공연실황). 제주는 15:10에 방송 소리가 서울 표준FM과 같았는데 편성표는 다른 프로그램이라, 일부 칸은 실제와 다를 수 있다.
  - 경남은 `0005-0155`와 `0100-0153`처럼 겹치는 줄이 있다. 울산·포항은 02:00~04:00이 `표준FM 정파`다.
- **스트림 이름**: 부산은 서울과 번호가 반대다. 부산CBS 플레이어는 표준FM에 `busan939`, 음악FM에 `busan981`을 쓰고, 소리도 `busan981`이 서울 음악FM과 같았다. 대구(`daegu`·`daegu939`)·광주(`gwangju`·`gwangju939`)는 각 사이트 플레이어와 같다. 강원CBS(춘천)는 스스로를 `강원CBS`라 부른다.

### 2.6 TBN 교통방송 (2026-12-15 조사)

- **채널**: TBN 사이트(`https://www.tbn.or.kr`)의 지역은 13개이고 우리 목록과 같다. 지역 코드(`area_code`)는 2 부산, 3 전남광주, 4 대구, 5 대전, 6 경인, 7 강원, 8 전북, 9 울산, 10 경남, 11 경북, 12 제주, 13 충북, 14 충남(1은 본부). 실시간 듣기 페이지가 지역마다 `playTbnAlive('{경로}')`로 부르는 스트림 경로가 우리 주소와 같다. 광주는 사이트에서 `전남광주`(`tbn 전남광주교통방송`)로 부른다.
- **지금 프로그램**: 실시간 듣기 페이지 `GET https://www.tbn.or.kr/onair/tbnlive.tbn?area_code={코드}`(서버가 만든 HTML)의 `<b id="forumName">`이 프로그램 이름, `<span id="mcInfo">`가 `MC : 황순유 │ 방송시간 : 09:00 ~ 10:55`다. 끝 시각이 있고, 지역 편성과 본부 중계가 이미 반영돼 있다(충남은 09시에 대전과 같은 `스튜디오 1029`). `curl` UA는 400.
- **편성표**: `GET /broadcast/program.tbn?page_code={지역 코드}&area_code={지역 코드}&today={YYYYMMDD}`. 날짜별(평일·주말이 다름) HTML 표에 시작 시각·제목·PD·MC·작가가 있고 끝 시각은 없다. 평일 06:00, 주말 05:00에 시작하고 마지막은 `24:00 tbn플레이리스트`(프로그램 페이지의 방송시간 `24:00~05:47`). `page_code`를 빼면 본부 편성만 나온다. 실시간 듣기 페이지가 끝 시각까지 주므로 이것은 쓰지 않는다.
- **설명**: TBN 사이트 "13개 FM방송을 운영하는 전국 네트워크를 갖춘 교통전문방송", 한국어 위키백과 `한국교통방송` 첫 문단 "교통정보 전문 FM 방송".

### 2.7 종교방송 (2026-12-15 조사)

모두 지역국 편성에 서울(본사) 중계가 섞여 있고, 각 방송사의 편성 자료가 지역마다 하루 전체(또는 지금부터 끝까지)를 준다.

| 방송사 | 자료 | 판정 |
|---|---|---|
| FEBC 13곳 | 실시간 듣기 플레이어(`seoul.febc.net/radio/schedule/live/{지사 번호}`)가 부르는 `GET https://seoul.febc.net/api/stream/current?channelId={채널 번호}` → `title`, `mcName`(진행자, 설교 시간에는 `새문안교회 이상학 담임목사`처럼 설교자), `startTime`·`endTime`. 채널 번호는 지사 번호와 다르다(서울 175, 부산 1219 …). 날짜별 편성표 HTML(`/radio/schedule?searchDate=&searchBranchId=`)도 있으나 시작 시각만 있다. 플레이어의 스트림은 `https://mlive3.febc.net/live5/{이름}`(전남동부만 `/live/jndblive`, `live5`는 404)이고 13개 모두 CORS 허용 | 사용(지금 프로그램 API) |
| WBS 5곳 | 온에어 페이지 `https://wbsi.kr/onair_radio.php?r={서울\|부산\|대구\|광주\|전북}`에 든 오늘 편성 JSON(`<script class="wbs-onair-day-data">`). 00:00~24:00, 끝 시각 있음, 진행자는 제작진 글(`man`, `진행 : 최소영 / 제작 : …`) 안. 지역 프로그램은 제목 끝에 `_부산` 등. 주간 표(`schedule_radio.php?r=&w=`)는 시작 시각만 | 사용 |
| BBS 5곳 | 온에어 위젯이 부르는 `POST https://www.bbs.or.kr/HOME2/controls/` JSON `{"ACT":"SCHEDULE_CUR_NEW","CODE":"{코드}","GUBUN":"RADIO"}` → 지금 프로그램부터 오늘 끝까지 `StartTime`·`EndTime`(끝 `23:59`)·`ProgramName`. 진행자 필드 없음. 코드는 `WWW`(서울)·`BUSAN`·`DAEGU`·`KWANGJU`·`JEJU`. 사이트에는 `WWW`만 보이고 나머지는 대입해 찾았다. 같은 코드를 온에어 페이지(`?ACT=ONAIR&pType=RADIO&CODE=`)에 주면 그 지역 스트림 주소가 나와 우리 주소와 같다. 날짜별 편성표 조각(`template/ajaxSchedule.html?CODE=&SchGubun=RADIO&SchDate=`)은 시작 시각만이고 같은 시각에 두 줄인 곳이 있다. 지역 사이트의 편성표는 손으로 고친 주간 표라 쓰지 않는다 | 사용 |
| CPBC 4곳 | 라디오 앱·홈페이지가 부르는 `GET https://apis.cpbc.co.kr/radio-api/schedule/{지역 번호}/{YYYYMMDD}`(01 서울, 02 대전, 03 대구, 04 광주, 05 부산). 날짜별, 05:00~26:00(`25:00` 표기), 끝 시각 있음, 맨 끝 `방송시간이 아닙니다`(26:00~28:59). 진행자 필드 없음. 대전은 공개 스트림을 찾지 못해 채널이 없다 | 사용 |

- **설명**: FEBC 지역국 한국어 위키백과 첫 문단 "개신교계 방송 중 하나로서"(대전극동방송 문서만 이 말이 없다), WBS 사이트 메타 설명 "원불교 교화 방송", BBS 한국어 위키백과 `BBS불교방송` 첫 문단 "대한민국 최초의 불교 라디오 방송국", CPBC 지역국 첫 문단 "천주교 계통 FM 라디오 방송국".
- **목록 밖**: BBS 청주·춘천·울산(사이트 지역방송 목록에 있음), CPBC 대전은 우리 목록에 없다.

### 2.8 보도·기타 (2026-12-15 조사)

| 채널 | 자료 | 판정 |
|---|---|---|
| YTN 라디오 | 날짜별 HTML `https://radio.ytn.co.kr/schedule/daily.php?ymd={YYYYMMDD}`, 00:00~24:00, 시작 시각만(`<div class="time">HH:MM -`). 매시 57분 `날씨와 교통`(3분) 같은 토막이 있고, 부는 `1~2부`처럼 적는다. 그 주(일요일)까지만 있다 | 사용 |
| TBS FM·eFM | 첫 화면 `http://tbs.seoul.kr/fm/index.do`·`/eFm/index.do`(서버가 만든 HTML)의 `div.nextPro`가 지금 프로그램부터 오늘 끝(`23:59`)까지 시각·제목·진행자(`진행 - 유정현`, `MC - EQ Hwang`)를 준다. 날짜별 편성표(`schedule.do?onDate=`)는 시작 시각만이고, eFM은 이번 주가 `No program list.`다. https는 중간 인증서가 빠져 있어(GlobalSign GCC R46 OV TLS CA 2025) http로 받는다 | 사용(첫 화면) |
| OBS 라디오 | 날짜별 HTML `https://www.obs.co.kr/schedule/?type=radio&year=&month=&day=`(0 없는 숫자도 됨), 00:00~24:00, 30분 단위 `N부`, 시작 시각만. 지금 줄은 `class="bg first time"`. 지금 프로그램 JSON `/api/radio/schedule/`도 있으나 부마다 따로다 | 사용(날짜별 HTML) |
| iFM 경인방송 | 날짜별 HTML `https://www.ifm.kr/schedule?date={YYYY-MM-DD}`, 00:00~24:00, 시작 시각만, 진행자 없음. 부 표시(`1부, 2부`)는 둘째 줄. 다음 주까지 있다 | 사용 |
| KFN 라디오(국방FM) | 날짜별 JSON `POST https://radio.dema.mil.kr/web/api/v1/media/radio/fmTimeTableListAjax.do` 본문 `{"program_date":"YYYYMMDD"}`(`Content-Type: application/json` 필요) → `map.resultList[]`의 `program_time`·`program_end_time`(`HHMM`), `program_title`, `movie_actor`(진행자). 00:00~24:00. `curl` UA는 400. 사이트와 플레이어는 `KFN Radio`, 한국어 위키백과는 `KFN 라디오`(국방FM·국군방송은 넘겨주기) | 사용 |
| 국악방송 3곳 | 날짜별 HTML `https://www.igbf.kr/gugak_web/?sub_num=786&otherDay={YYYYMMDD}` 한 장에 세 채널. 줄마다 `HH:MM ~ HH:MM`(끝 시각 있음), 공통 칸(`col-all`, 전국·광주·대전 공통) 또는 전국 칸(`col-main`)과 지역 칸(`col-region`의 `tag-gj`·`tag-dj`). 지역 표시가 빠진 줄이 있다(12-15 12~14시 광주) | 사용 |

- **설명**: YTN 사이트 메타 설명 "뉴스 전문 방송", OBS 한국어 위키백과 첫 문단 "종합 라디오 방송 채널", KFN 라디오 첫 문단 "대한민국 국방부가 관할하는 라디오 채널"(넘겨주기 이름 `국군방송`), 국악방송 3곳 첫 문단 "국악 전문 공영 (라디오) 방송국". TBS FM은 나무위키 `TBS FM` 정보상자 "주요 편성 뉴스·시사·음악·예능·기상/교통정보·재난방송"에서 앞의 셋, iFM은 나무위키 `경인방송` 정보상자 "주요 분야 뉴스·시사·연예·음악·교통·재난정보"에서 TBS FM과 같은 셋(운영자 결정, 2026-12-15).
- **주의**: 국악방송 옛 주소 `gugakfm.co.kr`은 이제 관계없는 사이트다. 공식은 `igbf.kr`.

### 2.9 외국어방송 (2026-12-15 조사)

| 채널 | 자료 | 판정 |
|---|---|---|
| TBS eFM | §2.8 TBS와 같은 첫 화면(`/eFm/index.do`). 중국어 프로그램도 있다 | 사용 |
| Arirang Radio | 편성 페이지가 부르는 사이트 중계 주소 `POST https://www.arirang.com/v1.0/open/external/proxy`, 본문 `{"address":"https://script.arirang.com/api/v1/bis/listScheduleV3.do", …, "dmParam":{"chanId":"CH_R","broadYmd":"YYYYMMDD","planNo":"1"}}` → `responseBody.dsSchWeek[]`의 `broadHm`(`HHMM`), `broadRun`(분), `displayNm`. 날짜별, 00:00~24:00. `script.arirang.com`을 바로 부르면 403 | 사용 |
| 부산영어방송 | 편성표 페이지 `https://www.befm.or.kr/sub/template.php?midx=37&lang=ko`. 요일 묶음(`mon`·`tue-thu`·`fri`·`sat`·`sun`) 고정표, 시작 시각·진행자, 제목 앞 `[ L ]`(자체)·`[ A ]`(아리랑 중계). 날짜가 없어 특집·공휴일을 모른다 | 사용(고정표) |
| 글로벌광주방송 | 요일별 HTML `https://www.ggn.or.kr/sub/content.do?cno=14&menuNo=94&day={1=월 … 7=일}`, 00:00~24:00, 끝 시각 있음. 고정표. `curl` UA는 400 | 사용(고정표) |
| AFN 3곳 | AFN Pacific 사이트는 403(Akamai), AFN Go 편성 API는 빈 목록, 스트림 메타데이터도 비어 있다 | 불가 |

- **설명**: TBS eFM 한국어 위키백과 첫 문단 "영어 전문 FM 라디오 방송국", 아리랑 라디오 첫 문단 "한국의 시사, 문화, 및 역사에 관한 영어 정보", 부산영어방송재단 "영어 전문 공익 FM 라디오 방송국", 글로벌광주방송 "영어 전문 FM 라디오 방송국", AFN Korea "주한 미군의 방송국".

### 2.10 공동체라디오 (2026-12-15 조사)

- **마포FM**: 서울 마포구 전역과 서대문구 일부를 가청권으로 하는 소출력 공동체 라디오, FM 100.7MHz·3W(나무위키 `마포FM`, 공식 사이트 바닥글 "마포FM · 100.7MHz"). 공식 홈페이지(`mapofm.net`)의 `실시간 방송듣기`는 공동체라디오 웹플레이어 씨알(`https://cradio.kr/mapofm/`, 베타)로 이어진다. 그 플레이어가 재생하는 주소는 `https://stream.cradio.kr/mapofm`(Shoutcast MP3 96kbps). CORS 헤더는 없지만 WBS처럼 `<audio>`로 직접 재생한다.
- **편성**: 씨알 플레이어가 부르는 `GET https://cradio.kr/api/schedule/mapofm.json` → `schedule[]`의 `day`(`월요일` …), `startTime`·`endTime`(`6:50`처럼 앞 0 없음), `programName`. 요일별 고정표이고 끝 시각이 있다. 06:50 `방송개시멘트` ~ 다음 날 00:00~00:10 `방송종료멘트`, 빈 시간은 `BGM`·`MIXTAPE`. 플레이어도 05:00 전은 전날 편성으로 본다. 공식 홈페이지 첫 화면의 편성표(주요 프로그램만, 시작 시각만)와 주요 프로그램이 같다(월·화·토·일 대조).
- **설명**: `마포공동체라디오`(공식 사이트 바닥글의 법인·방송 이름 "마포공동체라디오", 운영자 결정).
- **성남FM**: 경기도 성남시 일원을 가청권으로 하는 소출력 공동체 라디오, FM 90.7MHz·3W(나무위키 `성남FM`, 공식 사이트 `fmnara.com` 제목 "성남 FM 90.7 MHz"). iFM과 주파수가 같다. 공식 사이트의 듣기 버튼은 `http://115.85.182.39/seongnamfm`(http, IP 주소)을 열고, 씨알의 `https://stream.cradio.kr/seongnamfm`은 같은 방송(`icy-name: SeongNamFM`, MP3 96kbps)이다. https 페이지 안에서 재생되도록 씨알 주소를 쓴다. 씨알은 성남FM 편성을 꺼 두었고(`schedule_enable: false`), 공식 편성표는 2019년 1월판(공지 게시물)뿐이라 지금 프로그램은 보이지 않는다. 설명은 `성남공동체라디오`(운영자 결정. 공식 사이트에는 이 표기가 없다).
- **서대문FM**: 서울 서대문구를 가청권으로 하는 공동체 라디오 `마이FM 91.3 서대문공동체라디오`, FM 91.3MHz·10W, 07:00~다음 날 01:00(나무위키 `서대문공동체라디오`, 공식 사이트 `sdmradio.net` "FM 91.3MHz"). 공식 사이트의 듣기 링크(`bit.ly/sdmfmnow`)는 `http://115.68.193.176:8000/sdmfm`(Icecast, 192kbps)로 간다. 이 서버는 공동체라디오 여러 곳이 함께 쓰고(마운트 14개), 443 포트가 같은 서버를 `icecast.radios.kr` 인증서로 https 제공한다. `https://icecast.radios.kr/sdmfm`(DNS가 같은 IP, 같은 마운트, CORS 허용)을 쓴다. 편성표는 블로그(`blog.naver.com/sdmfm`)의 월별 이미지뿐이라 지금 프로그램은 보이지 않는다. 유튜브 라이브(`[ON AIR] 서대문FM 방송 실시간 듣기`)도 있지만 페이지 안 플레이어로 재생할 수 없다. 설명은 공식 이름 `서대문공동체라디오`(운영자 결정).
- **수원FM**: 경기도 수원시의 공동체 라디오, FM 96.3MHz(공식 사이트 `sonefm963.com` 메타 설명 "96.3MHz 실시간 라디오 듣기"). 사이트 제목과 씨알은 `수원공동체라디오`, 브랜드는 `SoneFM`이다. 이름은 다른 공동체라디오에 맞춰 `수원FM`, 설명은 `수원공동체라디오`로 한다(운영자 결정). 공식 사이트의 `실시간 라디오 듣기`는 `http://115.85.182.39/sonefm`(성남FM과 같은 서버)이고, 씨알의 `https://stream.cradio.kr/sonefm`은 같은 방송(`icy-name: sonefm`, MP3 96kbps)이라 씨알 주소를 쓴다. 편성표는 편성정보 페이지의 월별 이미지뿐이라 지금 프로그램은 보이지 않는다.
- **단원FM**: 경기도 안산시 단원구의 공동체 라디오, FM 88.7MHz. 운영 법인은 `(사)안산공동체미디어`(공식 사이트 `dwfm.communityradio.kr` 방송국 소개 "(사)안산공동체미디어 상호문화도시 안산 단원FM88.7MHz"). 이 사이트는 공동체라디오 여러 곳(단원FM·전주FM·광주FM 등)이 함께 쓰는 `communityradio.kr` 플랫폼이다. 공식 듣기 주소는 `http://radiostream.communityradio.kr:80/dwfm1`(Icecast, https 없음)이고, 씨알의 `https://stream.cradio.kr/dwfm1`은 같은 마운트·같은 방송 정보(`icy-name: RadioBOSS Stream`, 128kbps)라 씨알 주소를 쓴다. 편성표는 게시판 글인데 방송국을 고른 세션이 있어야 목록이 나오고, 씨알도 편성을 꺼 두어 지금 프로그램은 보이지 않는다. 설명은 법인 이름 `안산공동체미디어`(운영자 결정).
- **공동체라디오 13곳 추가**: 방송국 목록·주파수·가청권은 나무위키 `공동체 라디오`의 방송국 표와 한국공동체라디오방송협회 플랫폼(`fm.namhaefm.com/stations`, 24곳)을 맞춰 봤다. 스트림은 두 서버에서 고른다. 씨알(`stream.cradio.kr`, 플랫폼의 `streamUrl`과 같은 주소): 세종FM `sejongfm`, 옥천FM `obn`, 전주FM `jcfm1`(플랫폼의 `jcfm`은 404, 단원FM처럼 `communityradio.kr`의 마운트 이름), SCN성서FM `scnfm`, 대구동구FM `daegufm`, 연제FM `yeonjefm`. `icecast.radios.kr`(서대문FM과 같은 서버, 마운트 이름이 방송국 이름): 관악FM `gwanakfm`, GO구리FM `gurifm`, GBS고려방송 `crfm`(나무위키 GBS고려방송 문서의 듣기 링크 `crfm.radios.kr`), 순천FM `suncheonfm`, 영주FM `yeongjufm`, 상주FM `sangjufm`, 남해FM `namhaefm`. 이름은 나무위키 표의 이름(연제FM은 별칭 우리FM 대신, SCN 성서공동체FM은 플랫폼의 짧은 이름), 설명은 앞 5곳과 같은 `지역+공동체라디오`(GBS고려방송은 `고려인마을 공동체라디오`). 편성표는 보지 않아 지금 프로그램이 없다.
- **넣지 않은 곳**: 금강FM(2026-08-20 방송 종료, 나무위키), 태백FM·영월FM·한밭FM·광주FM·성주FM(두 서버에 이름이 맞는 마운트가 없고, `icecast.radios.kr`의 `sjfm`·`medialife`는 어느 방송인지 모름), 허가를 반납한 연수공동체FM·인천FM·화성FM.

### 2.11 지금 나오는 곡 (2026-12-22 조사)

방송사 앱·웹 플레이어가 부르는 API를 찾아 직접 불러 확인했다(13:35~14:55 KST, 곡이 바뀌는 것까지 지켜봄). 스트림(HLS)에는 네 곳 모두 곡 정보가 없다(ID3에 `PRIV` 시각만, `#EXTINF` 제목 빈칸).

| 방송사 | API | 쓸 것 | 채널 | CORS |
|---|---|---|---|---|
| MBC | `https://miniapi.imbc.com/music/somitem?rtype=jsonp&callback=cb` (§2.1) | `[{ Channel, RegDate, SomItem }]`. 곡이 최근에 등록된 채널만 들어 있다. `RegDate`는 등록(시작) 시각뿐이라 끝을 모른다 | 표준FM `STFM`, FM4U `FM4U`. 올댓뮤직 `CHAM`은 한 번도 나오지 않는다 | 없음(JSONP) |
| SBS | `https://gorealrainteraction.radio.sbs.co.kr/simple/{powerfm\|lovefm\|gorealram}` | `data.playlist`의 `SONG_TITLE`, `ARTIST_NAME`, `START_TIME`·`END_TIME`(숫자 `YYYYMMDDHHmmss` KST), `DISPLAY_YN`. 곡이 나오는 동안 `END_TIME`이 지금+3초쯤으로 계속 밀리고, 곡이 끝나면 멈춘다. 공식 플레이어는 `END_TIME`이 30초 넘게 지나면 곡을 숨기고 60초마다 다시 묻는다 | 파워FM(S07), 러브FM(S08), 고릴라M(S19) | `*` |
| KBS | `https://kong2017.kbs.co.kr/api/mobile/select_song_list?rtype=json&program_code={코드}` | `items[]`(최신 먼저)의 `song_title`, `artist`, `timestamp`(시작, `YYYYMMDDHHmmss` KST 문자열), `duration`(초, 문자열). 프로그램 코드는 §2.1 `onair_now`의 `schedules[0].program_code`. 곡이 시작되고 8~51초 뒤에 목록에 들어온다. 여러 코드를 한 번에 물으면 40개로 잘리고 순서가 섞이므로 지금 프로그램 하나만 묻는다 | 1·2·3라디오, 2FM, 한민족방송(21·22·23·25·26). 1FM(24)은 어느 날짜·코드로도 0건(선곡표는 게시판 글뿐) | 없음(JSONP 가능) |
| CBS | `https://appradio.cbs.co.kr/50/01/InfoCache_OnAirSong.asp?ch={0\|1\|2}` | `{ CH, ChangeTC, PID, TITLE }`. `TITLE`은 `제목 - 가수` 한 줄이고 곡이 없으면(말, 광고) `""`. `ChangeTC`는 바뀐 시각(KST 자정부터 초), 실제 시작보다 5초쯤 늦다. 본문은 JSON인데 `content-type`이 `text/html`. CBS 레인보우 앱(`com.droid.artes`)의 문자열에서 찾았다 | ch 0 음악FM, 1 표준FM, 2 JOY4U(서울만, `station`은 무시된다) | `*` |

- **스트림 지연**: HLS로 들으면 소리가 방송보다 20~40초 늦다. 그래서 곡이 끝난 뒤 60초까지는 지금 곡으로 본다(06 §10).
- **다른 곳**: CBS `GetInfo_Song_List.asp?pid=&fetchDate=`(프로그램별 그날 곡 목록, 제목·가수 따로)와 SBS `apis.sbs.co.kr/radio-api/playlist/{vodId}/{YYYYMMDD}`(프로그램별 그날 목록)도 있다. 지금 곡은 위 API로 충분해 쓰지 않는다.
- **실시간 곡 정보가 없는 곳**(같은 날 확인): TBN(프로그램별 선곡표 게시판, 곡마다 시각이 없고 방송 중인 프로그램은 아직 안 올라옴), KNN(뮤직클라우드 선곡표를 전날 미리 올림), UBC·TBC(편성표뿐), EBS(세계 음악 기행 선곡표 게시판뿐, 반디는 강좌). 지역민방이 SBS 프로그램을 중계하는 시간에는 SBS 곡 정보가 맞을 수 있으나 지역 광고·시간 차이가 있어 쓰지 않았다.


### 2.12 방송사 홈페이지 (2026-12-23 조사)

채널 191개마다 방송사가 운영하는 공식 페이지 하나를 찾았다(04 ADR-34, 06 §2 `home`). 로컬 모델(Qwen)이 방송사 그룹별 8묶음으로 조사하고, 묶음마다 결과를 대조해 고쳤다. 주소는 모두 같은 날 다시 접속해 200을 확인했다. 조사 원본(저장한 페이지, 묶음별 보고)은 저장소 밖 `build/research/homepage/`에 있다.

- **결과**: 185개에 주소(채널 페이지 13, 라디오 페이지 58, 홈페이지 112, 공식 유튜브 2), 6개 없음. 서로 다른 주소 120개.
- **채널 페이지**: TBN 13곳(`tbn.or.kr/main.tbn?area_code=N`, 첫 화면 지역 메뉴의 번호와 대조).
- **라디오 페이지**: 본사 KBS(`radio.kbs.co.kr`, 채널별 페이지는 재생 화면뿐)·MBC(`imbc.com/broad/radio/`)·SBS·EBS·CBS, 지역민방 대부분, CBS 지역국 9곳(첫 화면 "라디오" 메뉴가 가리키는 `/weekly_schedule`. 주소에 radio가 든 `/radio`는 설교 게시판이다).
- **지역국**: KBS 18곳(`도시.kbs.co.kr`), 지역 MBC 16곳, CBS 14곳, 극동방송 13곳(`도시.febc.net`. 광주 `gj`·전북 `jb`·전남동부 `jndb`는 페이지 본문의 방송국 이름으로 확인), 불교방송·평화방송 부산·대구·광주는 자체 사이트. 자체 사이트가 없어 본사를 쓴 곳: 제주불교방송(`jejubbs.com`은 다른 사이트), 원음방송 지역국 4곳, 광주·대전국악방송(본사 사이트에서 지역 프로그램을 보임), TBS eFM(TBS 라디오 페이지).
- **http만 되는 곳** 6개(https는 인증서 오류나 연결 안 됨): 성남FM, GO구리FM, SCN성서FM, TBS, 부산평화방송, 강원영동CBS.
- **공식 유튜브**: 대구동구FM, 영주FM(사이트 없음).
- **없음**: AFN 3곳(공식 `afnpacific.net`은 자동 조회에 403), 옥천FM·순천FM·상주FM(공식 사이트·계정을 찾지 못함).

### 2.13 라디오 편성표 페이지 (2026-12-23 조사)
- 191개 중 138개에 편성표 주소를 찾았다(그 채널만 `channel` 109, 여러 채널 `group` 29). 서로 다른 주소 124개는 모두 200(같은 날 다시 확인). http만 되는 곳 6(TBS FM·eFM, 강원영동CBS, 제주불교방송, 부산평화방송, SCN성서FM).
- 날짜 없이 오늘이 열리는지 확인했다. KBS는 `search_day`가 없으면 여는 날, TBN은 `today`가 없으면 오늘이다. GGN은 `day=0`이 오늘이다(페이지 스크립트 "현재 요일 보여주기", 1~7이 월~일). 원음방송 `w`, 광주평화방송 `ymd`, MBC강원영동 `d`는 빼도 오늘이 열린다.
- 본사: KBS 라디오 편성표 한 페이지(8채널, `group`), MBC `schedule.imbc.com/schedule.html?chcode=`, SBS `schedule/index.html?type=ra&channel=`, CBS `schedule?type=fm|musicFm|joy4u`, EBS `schedule?channelCd=`.
- 지역: KBS 지역국 40개는 없다. `schedule.kbs.co.kr`의 지역 탭(`type=localList&area_type=`)은 지역 TV 편성만 보인다. 지역 MBC 32개는 모두 자체 편성표가 있다. 다만 울산·MBC경남·대구·MBC충북 8개는 주마다 올리는 게시판 목록이라 표는 한 번 더 눌러야 한다. CBS 지역국은 `weekly_schedule`(표준·음악FM 한 페이지), TBN 13곳은 `program.tbn?page_code=N&area_code=N`(N은 meta의 area), FEBC 13곳은 `/radio/schedule`이다. 광주·대전국악방송은 본사 페이지의 지역 칸(`group`)을 쓴다.
- 스크립트로만 그리는 페이지(아리랑 등)는 헤드리스 Chrome으로 그린 HTML을 증거로 남겼다.
- 날짜 없는 고정 주간표·이미지라 특집·결방이 안 보일 수 있는 곳: 부산MBC(PDF), 원주MBC, G1, 강원CBS, 강원영동CBS, BBS 부산·대구·광주·제주, 부산·대구평화방송, 관악FM, GBS고려방송, 수원FM, 전주FM, SCN성서FM. 연제FM은 주간 게시가 늦어 지난주가 보일 수 있다. 제주불교방송(`jejubbs.co.kr`)은 본사 편성표 페이지가 잇는 곳이지만 표가 오래됐을 수 있다.
- 없음 53: KBS 지역국 40, AFN 3(봇에 403), 공동체라디오 10(서대문·성남·단원·구리·옥천·순천·대구동구·영주·상주·남해: 편성표 페이지가 없거나 오래됨). 원본·보고: `build/research/timetable/`(저장소 밖).

## 3. 실행 환경

| 항목 | 확인 결과 |
|---|---|
| Node.js | v22.22.1 (내장 `fetch`, `AbortSignal.timeout`, `WebSocket` 사용 가능) |
| npm | 사용 가능 |
| 브라우저 | Google Chrome, Firefox 설치됨(Chrome은 헤드리스 테스트에 사용) |
| hls.js | 1.7.4 (npm) |

## 4. CORS 검증 결과

브라우저는 다른 사이트에서 데이터를 가져올 때, 상대 서버가 `Access-Control-Allow-Origin` 헤더로 허용하는지 확인한다(CORS).
`Origin: http://localhost:3000` 헤더를 붙여 요청하고 응답 헤더를 확인했다.

### 4.1 주소 발급 API

| 대상 | 허용 여부 | 의미 |
|---|---|---|
| KBS API | 허용(`*`) | 브라우저에서 직접 호출 가능 |
| SBS API | 허용(`*`) | 브라우저에서 직접 호출 가능 |
| MBC API | **불허** | 브라우저에서 직접 호출 불가 |
| EBS 온에어 페이지 | **불허** | 브라우저에서 직접 호출 불가 |

→ **결론 1: 주소 발급은 서버가 대신 해야 한다.** Node 서버는 브라우저가 아니라 CORS 제한을 받지 않는다.

### 4.2 스트림 서버

| 대상 | 허용 여부 |
|---|---|
| KBS | 허용(요청한 Origin을 그대로 돌려줌) |
| SBS, MBC, CBS, TBN, YTN, 대구MBC | 허용(`*`) |

→ **결론 2: 스트림은 브라우저가 방송사에서 직접 받을 수 있다. 서버에 스트림 중계(프록시)를 두지 않는다.**
허용하지 않는 일부 채널은 재생할 수 없다는 점을 감수한다(위험 R-03).

## 5. 라이선스 검토

- 원본 저장소에는 라이선스 파일이 없다. 라이선스가 없으면 저작권자가 모든 권리를 가지므로 코드를 복사하거나 변형해 쓸 수 없다.
- 따라서 **코드는 새로 작성하고**, 스트림 주소와 API 규칙 같은 사실 정보만 참고한다.
- 방송 콘텐츠 자체의 저작권은 각 방송사에 있다. 이 앱은 방송사가 공개한 스트림을 개인적으로 듣는 데에만 쓴다.
- MBC mini 웹 플레이어(`miniwebapp.imbc.com`) 아래에 다음 고지가 있다(2026-12-14 확인): "MBC 라디오의 모든 실시간 방송 및 다시듣기와 팟캐스트 콘텐츠는 MBC의 사전 동의 없이 영리목적으로 사용되거나 재링크(링크제공 포함) 될 수 없습니다." 이 앱은 MBC 본사 채널의 주소를 MBC API에서 받아 브라우저에 알려 주므로 "재링크(링크제공 포함)"에 해당할 수 있다. 운영자는 지금처럼 두기로 했다(2026-12-14, 11 R-05).

## 6. 특이 사례 (개발 중 발견)

| 대상 | 현상 | 원인 | 영향 |
|---|---|---|---|
| 안동MBC | Node와 브라우저에서 응답이 오지 않음(curl은 정상) | 서버가 `Sec-Fetch-Mode: cors` 헤더가 있는 요청에 응답하지 않음. 브라우저의 hls.js 요청에는 항상 이 헤더가 붙는다. | 브라우저 재생 불가 |
| 제주MBC | Node에서 TLS 오류 | 서버가 중간 인증서를 보내지 않음 | Node 점검에서는 실패로 보이지만 Chrome은 중간 인증서를 스스로 받아 와서 정상 재생 |
| MBC 보이는 라디오 | 주소는 발급되지만 스트림이 500 오류 | 처음엔 방송사 서버 문제로 봤으나, 실제로는 옛 API(`boraplay.ashx`)를 쓴 탓. 채널별 API로 바꿔 해결(§2, 11 ISS-01) | 해결 |

## 7. 다시 검증하는 방법

```bash
# 주소 발급 API가 응답하는지
curl -s https://cfpwwwapi.kbs.co.kr/api/v1/landing/live/channel_code/24 | head -c 300
curl -s "https://sminiplay.imbc.com/aacplay.ashx?agent=webapp&channel=mfm"
curl -s "https://apis.sbs.co.kr/play-api/1.0/livestream/powerpc/powerfm?protocol=hls&ssl=Y"

# 스트림 서버가 CORS를 허용하는지 (access-control-allow-origin 헤더 확인)
curl -s -D - -o /dev/null -H "Origin: http://localhost:3000" \
  "https://m-aac.cbs.co.kr/mweb_cbs939/_definst_/cbs939.stream/playlist.m3u8" | grep -i access-control
```

기준 구현이 있으면 `npm run check`로 전체를 한 번에 확인할 수 있다.

## 8. 조사 결론 요약

1. 서버는 **채널 목록 제공**과 **스트림 주소 발급**만 맡고, 소리 데이터는 다루지 않는다.
2. 토큰 방식 방송사는 해석기(resolver)로 주소를 받아 오고, 짧게 캐시한다.
3. 재생은 브라우저에서 hls.js로 하고, HLS가 아닌 스트림(WBS, AFN)은 `<audio>`로 직접 재생한다.
4. 방송사 주소는 수시로 바뀌므로 **점검 도구가 필수**다.
