# 06. 데이터 설계서

> 문서 번호 DOC-06 · 버전 1.0 · 작성일 2026-12-09

## 1. 권역 (`src/regions.js`)

배열 순서가 탭 순서다. 개수는 전국 공통 채널 5개를 포함한 값이다.

| id | 이름 | 채널 수 |
|---|---|---|
| `seoul` | 수도권 | 34 |
| `busan` | 부산·울산·경남 | 36 |
| `daegu` | 대구·경북 | 28 |
| `gwangju` | 광주·전남 | 30 |
| `jeonbuk` | 전북 | 16 |
| `daejeon` | 대전·세종·충남 | 16 |
| `chungbuk` | 충북 | 15 |
| `gangwon` | 강원 | 23 |
| `jeju` | 제주 | 15 |

## 2. 채널 데이터 모델 (`src/stations.js`)

```js
{
  id: 'kbs-1fm',                                   // 필수. 고유 id
  name: 'KBS 1FM',                                 // 필수. 화면 이름
  desc: '클래식FM',                                // 선택. 이름 아래 작게 보이는 설명
  group: 'KBS',                                    // 필수. 방송사 그룹
  regions: ['seoul'],                              // 필수. 표시할 권역. ['*']는 전국
  source: { resolver: 'kbs', code: '24' },         // 필수. 문자열이면 고정 URL
  bora: { resolver: 'kbs', code: '24', index: 1 }, // 선택. 보이는 라디오 소스
  video: false,                                    // 선택. 기본 소스가 영상이면 true
  meta: { provider: 'kbs', code: '24', local: '00' }, // 선택. 지금 프로그램·곡 정보를 가져올 곳
  home: { url: 'https://...', label: 'KBS 1FM 홈페이지' }, // 선택. 재생 영역 지구본 링크(07 §2)
  timetable: { url: 'https://...', label: 'KBS 1FM 편성표' }, // 선택. 있으면 지구본이 home 대신 연다
  freq: [{ band: 'FM', value: '93.1', area: '서울' }], // 자동. src/freq.js에서 붙인다(아래 '주파수')
}
```

| 필드 | 형식 | 규칙 |
|---|---|---|
| `id` | string | 전체에서 유일해야 한다. 중복이면 서버 시작 시 오류로 멈춘다 |
| `source`, `bora` | string 또는 object | 문자열: `http(s)://`로 시작하는 고정 URL. 객체: `{ resolver: '<이름>', ...옵션 }` |
| `regions` | string[] | §1의 id 또는 `'*'` |
| `desc` | string | 이름만으로 어떤 방송인지 알기 어려운 채널에 단다. KBS는 채널별로 한 번 적고 지역국이 물려받는다(`KBS_CHANNELS`). MBC도 같은 방식이다(`MBC_DESC`, 지역 MBC 16곳이 물려받음). SBS는 `SBS_DESC`이고, 지역민방은 어느 네트워크인지 적는다. EBS는 채널에 바로 적는다. CBS는 `CBS_DESC`이고 지역국이 물려받는다. TBN은 13개가 같은 설명이다. **출처에서 확인한 내용만** 적는다(2026-12-14: KBS 별칭은 KBS 온에어 페이지 로고, 성격은 한국어 위키백과 각 채널 문서 첫 문단, WORLD 다국어는 KBS 편성표. MBC 채널 이름은 MBC 온에어 페이지·mini 플레이어 표기, 성격은 한국어 위키백과 첫 문단(표준FM "종합 전문", FM4U "대중음악, 연예오락 전문", 올댓뮤직 "24시간 논스톱 음악 전문"), 보이는 라디오는 MBC 영상 편성 API. SBS 채널 이름은 SBS 라디오 페이지 표기(`고릴라M`), 성격은 한국어 위키백과 첫 문단(파워FM "연예오락, 대중음악 전문", 러브FM "종합 전문")과 영어 위키백과 SBS V-Radio(고릴라M "a non-stop music station"), 네트워크는 한국어 위키백과 SBS 파워FM·러브FM 문서의 역사(9개 지역민방 파워FM 네트워크, KNN 러브FM은 러브FM 네트워크). EBS FM은 한국어 위키백과 첫 문단("주로 어학, 교육, 교양 프로그램"), 반디는 EBS 라디오 페이지 표기 `반디 외국어 전문`. CBS JOY4U는 한국어 위키백과 첫 문단("인터넷 크리스천 음악방송"), 음악FM은 한국어 위키백과 `CBS (대한민국의 방송사)` §현재("음악FM 방송은 대중음악을"). 표준FM은 같은 문단이 "시사보도"만 적어 운영자가 `시사·교양·종교`로 정했다(2026-12-14, 편성표의 뉴스쇼·라디오 세바시·성서강해·라디오강단과 맞음). TBN은 한국어 위키백과 `한국교통방송` 첫 문단("교통정보 전문 FM 방송", 2026-12-15). 종교방송은 지역국이 같은 설명을 쓴다(`febc`·`wbs`·`bbs`·`cpbc` 도우미): FEBC `개신교 방송`(지역국 위키백과 "개신교계 방송"), WBS `원불교 방송`(사이트 메타 설명 "원불교 교화 방송"), BBS `불교 방송`(위키백과 "불교 라디오 방송국"), CPBC `천주교 방송`(지역국 위키백과 "천주교 계통 FM 라디오 방송국", 03 §2.7). 보도·기타는 YTN `뉴스 전문`(사이트 메타 설명 "뉴스 전문 방송"), OBS `종합`(위키백과 "종합 라디오 방송 채널"), KFN `국군 방송`(위키백과 `KFN 라디오` 첫 문단 "국방부가 관할하는 라디오 채널", 넘겨주기 이름 `국군방송`), 국악방송 3곳 `국악 전문`(위키백과 "국악 전문 공영 방송국"). TBS FM·iFM `뉴스·시사·음악`(나무위키 정보상자의 "주요 편성"·"주요 분야"에서, 운영자 결정, 03 §2.8). 외국어는 TBS eFM·부산영어방송·글로벌광주방송 `영어 전문`(각 위키백과 첫 문단), 아리랑 `영어 · 한국 시사·문화`(위키백과 "한국의 시사, 문화, 및 역사에 관한 영어 정보"), AFN `주한미군 방송`(위키백과 `AFN Korea` "주한 미군의 방송국", 03 §2.9). 마포FM `마포공동체라디오`, 성남FM `성남공동체라디오`, 서대문FM `서대문공동체라디오`, 수원FM `수원공동체라디오`, 단원FM `안산공동체미디어`(운영자 결정, 03 §2.10). 그 뒤 13곳은 같은 `지역+공동체라디오` 규칙(GBS고려방송은 `고려인마을 공동체라디오`)) |
| `meta` | object | `{ provider: '<이름>', ...옵션 }`. §10의 제공자 |
| `home` | object | `{ url, label }`. 방송사가 운영하는 공식 페이지 하나(04 ADR-34). `url`은 있는 것 중 가장 구체적인 곳: 그 채널의 페이지(`channel`) → 방송사의 라디오 페이지(`radio`) → 방송사 홈페이지(`site`) → 방송사가 직접 운영하는 블로그·카페·유튜브 등(`social`). 지역국·지역 방송사는 본사가 아니라 그 지역국의 페이지. 위키, 앱 장터, 라디오 모음 사이트, 스트림 주소는 쓰지 않는다. `https://`를 쓰고, 그 사이트가 http만 주면 `http://`. 넘겨주기를 따라간 최종 주소를 적는다. `label`은 툴팁에 그대로 쓰는 이름: `channel`이면 `{채널 name} 홈페이지`, `radio`면 `{방송사} 라디오 홈페이지`, `site`면 `{방송사} 홈페이지`, `social`이면 `{방송사} 블로그`(카페·유튜브·페이스북·인스타그램). `{방송사}`는 그 사이트가 스스로 쓰는 이름(예: `KBS부산`, `부산MBC`). 주소를 찾지 못한 채널은 필드를 두지 않는다. 조사 결과는 03 §2.12 |
| `timetable` | object | `{ url, label }`. 방송사가 운영하는 라디오 편성표 페이지(04 ADR-35). 지구본 링크는 이것이 있으면 `home` 대신 연다. 그 채널만 보이는 편성표(`channel`) → 방송사의 라디오 편성표(여러 채널, `group`) 중 있는 것. 지역국·지역 방송사는 그 지역국 편성표이고, 없으면 필드를 두지 않는다(본사 편성표에는 지역 프로그램이 없다). 사람이 보는 HTML 페이지만 쓴다(JSON·API 주소 아님). 주소에 날짜를 넣지 않는다: 언제 열어도 그날(또는 그 주) 편성표가 보여야 한다. `https://` 규칙과 최종 주소는 `home`과 같다. `label`: `channel`이면 `{채널 name} 편성표`, `group`이면 `{방송사} 라디오 편성표`. 여러 채널이 같은 주소를 쓰면 `group`이다. 조사 결과는 03 §2.13 |

목록 API(05 §1)는 이 데이터에서 화면에 필요한 값만 뽑는다. `hasBora`(=`bora`가 있음), `video`, `hasNowPlaying`(=`meta`가 있음), `httpOnly`(=`source`가 `http://`로 시작하는 문자열)는 데이터에 따로 적지 않고 서버가 계산한다. `home`·`timetable`은 그대로 보낸다. `httpOnly` 채널은 2026-12-15 기준 18개다(FEBC 13곳이 https로 바뀜, 04 ADR-11).

### 주파수 (`src/freq.js`)

채널 id → `['FM 101.5 제주', 'FM 98.5 서귀포']`. 형식은 `FM|AM 값 지역`이고 FM은 MHz, AM은 kHz다. `stations.js`가 읽어 `freq: [{ band, value, area }]`로 붙인다. 형식이 틀리거나 없는 채널 id가 있거나, 전국 채널이 아닌 채널에 권역 밖 FM 지역이 있으면 서버 시작 시 오류로 멈춘다. 화면 표시는 07 §2 `#nowFreq`, 결정은 04 ADR-25.

| 규칙 | 내용 |
|---|---|
| 순서 | 첫 항목이 대표다(방송국 본거지의 주 송신소) |
| 권역 | 전국 채널이 아니면 채널이 속한 권역의 FM만 적는다(운영자 결정, 2026-12-14). 지역 이름마다 권역을 `AREA_REGION`(`src/freq.js`)에 적어 두고, 없는 이름이나 권역 밖 지역이면 서버 시작 시 오류로 멈춘다. 다른 권역에서 같은 방송을 중계한다고 확인되지 않은 보조국·중계소는 적지 않는다(04 ADR-30). AM은 송신소 위치라 검사하지 않는다 |
| AM | FM이 없는 채널만 적는다(운영자 결정, 2026-12-14). 지금은 KBS 한민족방송 제1방송(AM 972)뿐(김제 AM 1170은 제2방송이라 뺌). FM이 있는 채널에 AM이 있으면 서버 시작 시 오류로 멈춘다 |
| 범위 | 주요 송출 지역만, 최대 4개. 작은 난청 해소 중계소는 빼고, 방송사가 따로 지역으로 안내하거나 방송국 알림(콜사인 멘트)에서 부르는 곳은 넣는다 |
| 지역 이름 | 출처의 표기를 따른다(KBS는 `서울`, MBC·SBS·CBS는 `수도권`) |
| 전국 채널 | `regions: ['*']`인 국방FM·EBS FM·아리랑은 권역 id별로 적는다(`{ seoul: [...], busan: [...] }`). `stations.js`가 항목마다 `region`을 붙여 펴고, 화면은 고른 권역 것만 보인다. 전국 채널이 아닌데 권역별로 적거나 없는 권역 id를 쓰면 서버 시작 시 오류로 멈춘다. EBS FM은 9개 권역 모두, 국방FM은 6개(부산·울산·경남, 전북, 충북 없음), 아리랑은 제주뿐 |
| 없는 채널 | 인터넷·DMB 전용이거나 자체 주파수가 없는 7개: KBS WORLD 2개, MBC 올댓뮤직·보이는 라디오, SBS 고릴라M, EBS 반디, CBS JOY4U |
| 출처 | **확인한 값만** 적는다(2026-12-14 조사) |

2026-12-14 기준 166개 채널, FM 278개·AM 1개. 전국 채널 3개를 뺀 163개는 채널당 1개 100, 2개 47, 3개 12, 4개 4.

| 방송사 | 출처 |
|---|---|
| KBS | KBS 주파수 안내(radio.kbs.co.kr/frequency.html), 지역국 채널 페이지, 한국어 위키백과 지역국·채널 문서. KBS WORLD는 국내 주파수가 없다 |
| MBC | 한국어 위키백과 `MBC 표준FM`·`MBC FM4U`·지역 MBC 문서의 송신소 표, 지역 MBC 가청 권역 페이지, 서울은 MBC 뉴스 사이트. 대구MBC는 위키백과만 |
| SBS·지역민방 | 한국어 위키백과 각 방송사 문서와 `SBS 파워FM`·`SBS 러브FM` 역사. G1·JTV는 자사 사이트로도 확인 |
| EBS | 한국어 위키백과 `한국교육방송공사의 방송 송출 시설망`의 EBS FM 송신소 표(공공데이터포털 무선국 자료와 일치). EBS는 KBS 송신망을 쓰므로 권역마다 KBS 지역국별 주 송신소 하나를 적었다(대전은 계룡산 105.7, 전북은 모악산 106.9 등) |
| CBS | 지역 CBS 13곳 홈페이지와 한국어 위키백과 `CBS 표준FM`·`CBS 음악FM` |
| TBN·보도·기타 | TBN 주파수 안내(tbn.or.kr), 국악방송 방송채널현황-라디오(igbf.kr, 부산·대구·경주·전주·남원·청주·충주·제천은 따로 허가된 보조국이고 어느 방송을 내는지 안내가 없어 뺌), 국방FM(KFN) 라디오주파수 안내(지역별 표를 권역에 나눔), YTN·OBS·iFM·글로벌광주방송·부산영어방송·공동체라디오 5곳 자사 사이트(마포FM·성남FM·서대문FM은 나무위키도), 공동체라디오 13곳은 나무위키 `공동체 라디오` 방송국 표. 아리랑은 제주에만 FM이 있다(수도권 DMB는 2023-12-31 종료). TBS FM 95.1은 2026-12-01 정규 편성 재개(TBS 공지) |
| AFN | 공식 사이트(afnpacific.net)가 막혀(403) 한국어 위키백과 `AFN Korea`와 미 육군 기사(2016)로 확인. 부산 88.1은 따로 적힌 송신소라 대구 중계로 보지 않고 뺌 |
| 종교 | FEBC 전국지사안내, BBS 지역방송 목록, CPBC 회사 소개, WBS 라디오 주파수 페이지와 한국어 위키백과. FEBC 백령도 중계소는 두 출처의 값(106.7·106.9)이 달라 뺐다. 대전극동방송의 청주·음성 104.7은 충북이라 뺐다 |

### 소스 종류별 개수 (기준 구현)

| 종류 | 개수 |
|---|---|
| 고정 URL (https) | 112 |
| 고정 URL (http) | 18 |
| 해석기 `kbs` | 48 |
| 해석기 `mbc` | 3 |
| 해석기 `mbcBora` | 1 |
| 해석기 `busanMbc` | 2 |
| 해석기 `sbs` | 3 |
| 해석기 `ebs` | 1 |
| 해석기 `afn` | 3 |
| **합계** | **191** |

http 주소도 `http://localhost`에서는 재생된다. 페이지를 https로 제공하면 브라우저가 http 스트림을 막으므로(혼합 콘텐츠) 주의한다.

## 3. 방송사 그룹

데이터에 처음 나온 순서대로 화면에 표시한다.

| 그룹 | 채널 수 | 포함 |
|---|---|---|
| KBS | 46 | 본사 6, 지역국 18곳 40 |
| MBC | 36 | 본사 4(표준FM·FM4U·올댓뮤직·보이는 라디오), 지역 MBC 16곳 32. 본사 라디오 3개는 MBC 온에어 페이지의 라디오 채널과 같다(2026-12-14 확인) |
| SBS·지역민방 | 13 | SBS 3(파워FM·러브FM·고릴라M, SBS 라디오 페이지와 같은 순서), KNN 2, UBC, TBC, KBC, JTV, TJB, CJB, G1, JIBS |
| EBS | 2 | EBS FM, EBS 반디 |
| CBS | 19 | 본사 3, 지역 16(부산·대구·광주는 표준FM·음악FM). 본사는 CBS 온에어 페이지와 같다. 춘천국은 스스로 부르는 이름대로 `강원CBS`(2026-12-14 확인) |
| TBN 교통방송 | 13 | 13개 권역. 이름은 TBN 사이트 표기(광주 → `전남광주`, 2026-12-15 확인) |
| 보도·지역·기타 | 8 | YTN, TBS FM, OBS, iFM, KFN 라디오(옛 표기 국방FM, 사이트·위키백과 표기로 2026-12-15 변경), 국악방송 3 |
| 공동체라디오 | 18 | 마포FM·성남FM·서대문FM·수원FM·단원FM·관악FM·GO구리FM·세종FM·옥천FM·GBS고려방송·순천FM·전주FM·SCN성서FM·대구동구FM·영주FM·상주FM·남해FM·연제FM. 2026-12-15 운영자 결정으로 넣고 보도·지역·기타에서 떼어 따로 묶음(04 ADR-07) |
| 종교방송 | 27 | FEBC 13, BBS 5, CPBC 4, WBS 5. FEBC 주소는 공식 실시간 듣기 플레이어와 같다(2026-12-15) |
| 외국어방송 | 7 | TBS eFM, 아리랑, 부산영어방송, 글로벌광주방송, AFN 3 |

## 4. id 명명 규칙

| 형식 | 예 | 쓰임 |
|---|---|---|
| `{방송사}-{채널}` | `kbs-1fm`, `mbc-fm4u`, `cbs-joy4u` | 본사 채널 |
| `{방송사}-{채널}-{지역}` | `kbs-1fm-busan`, `mbc-sfm-ulsan`, `cbs-mfm-daegu` | 지역국 채널 |
| `{방송사}-{지역}` | `febc-busan`, `tbn-gyeongin`, `wbs-jeonbuk` | 채널이 하나인 방송사의 지역국 |
| `{방송사}-{채널명}` | `knn-lovefm`, `tjb-powerfm` | 지역민방 |
| `{방송사}` | `ytn`, `obs`, `ifm`, `arirang` | 채널이 하나뿐인 방송사 |

소문자 영문, 숫자, 하이픈만 쓴다. 한 번 정한 id는 바꾸지 않는다(사용자가 URL을 복사해 둘 수 있음).

## 5. 해석기 명세 (`src/resolvers.js`)

모든 해석기는 `fetch`에 5초 타임아웃을 두고, Chrome 브라우저의 User-Agent를 보낸다. 결과는 `resolveSource`가 앞뒤 공백을 지우고 `^https?://\S+$` 형식인지 검사한다. 형식이 맞지 않으면 오류(→ API 502)다.

| 해석기 | 옵션 | 동작 | 실패 시 |
|---|---|---|---|
| `kbs` | `code`, `index`(기본 0) | KBS API JSON의 `channel_item[index].service_url` | 오류 |
| `mbc` | `channel`(`sfm`·`mfm`·`chm`) | MBC API(`sminiplay.imbc.com`) 응답 본문 전체. HTTPS 연결이 실패하면 HTTP로 다시 부르고, 결과가 `https://*.imbc.com/` 주소인지 확인(04 ADR-13) | 오류 |
| `mbcBora` | `channel`(`sfm`·`mfm`, 생략 가능) | 영상 편성 API로 지금 영상 채널과 `BroadCastID`를 얻고(`mbcCurrentBora`), 채널별 주소 API(`nminiplay.imbc.com`, HTTP 재시도·도메인 확인은 `mbc`와 같음)에서 `BoraURL` 추출. `channel`을 주면 그 채널일 때만 | 영상이 없거나 다른 채널이면 `OffAirError` |
| `cbsBora` | `channel`(`fm`·`musicfm`·`joy4u`) | CBS 편성표(`POST www.cbs.co.kr/schedule/all/ajax`)에서 KST 현재 시각의 프로그램을 찾아 `visibleRadioUrl` 반환. 편성표는 KST 날짜가 바뀔 때만 다시 받음(약 900KB) | 영상 없는 프로그램이면 `OffAirError` |
| `sbs` | `path` | SBS API 응답 본문 전체 | 오류 |
| `busanMbc` | `kind`(`AM`·`FM`) | KST 날짜코드로 주소 생성(네트워크 호출 없음) | 없음 |
| `ebs` | `fallback` | 온에어 페이지에서 `liveotu.ebs.co.kr` URL 추출, `&amp;` 복원 | `fallback` 주소 반환 |
| `afn` | `station` | XML에서 상태 200인 첫 마운트포인트의 서버와 마운트로 `https://{서버}/{마운트}.{aac\|mp3}` 생성. 마운트가 `AAC`로 끝나면 `.aac` | `https://playerservices.streamtheworld.com/api/livestream-redirect/{station}.mp3`(그때 살아 있는 서버로 넘겨 줌. 2026-12-11 고정 서버 방식에서 변경, 11 ISS-15) |

### 5.1 KBS 코드표

채널 코드:

| 채널 | 코드 | 지역국 표기 |
|---|---|---|
| 1라디오 | 21 | 1라디오 |
| 2라디오 | 22 | 2라디오 |
| 3라디오 | 23 | (본사만) |
| 1FM | 24 | 음악FM |
| 2FM | 25 | (본사만) |
| 한민족방송 | 26 | (본사만) |

지역 코드(앞에 붙임, 예: 부산 음악FM `10_24`):

| 지역국 | 코드 | 편성 | 지역국 | 코드 | 편성 |
|---|---|---|---|---|---|
| 부산 | 10 | 1R 2R FM | 대전 | 60 | 1R 2R FM |
| 울산 | 11 | 1R | 청주 | 70 | 1R 2R FM |
| 창원 | 20 | 1R 2R FM | 충주 | 71 | 1R FM |
| 진주 | 21 | 1R | 춘천 | 80 | 1R 2R FM |
| 대구 | 30 | 1R 2R FM | 강릉 | 81 | 1R FM |
| 안동 | 31 | 1R | 원주 | 82 | 1R FM |
| 포항 | 32 | 1R | 제주 | 90 | 1R 2R FM |
| 광주 | 40 | 1R 2R FM | 전주 | 50 | 1R 2R FM |
| 목포 | 41 | 1R FM | 순천 | 43 | 1R |

### 5.2 부산MBC 날짜코드

KST(UTC+9) 기준 오늘 날짜 `yymmdd`의 각 숫자를 아래 문자로 바꾼다.

| 숫자 | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|---|---|
| 문자 | q | h | s | a | g | b | j | c | p | d |

예: 2026-12-08 → `261208` → `sjhsqp`. 자정(KST)이 지나면 주소가 바뀐다. 방송사 호출 없이 계산만 하므로 이 해석기의 결과는 캐시하지 않는다(§7). 그래서 자정이 지나면 바로 새 주소를 준다.

## 6. 보이는 라디오와 영상 채널

| 채널 id | 보이는 라디오 소스 |
|---|---|
| `kbs-1radio`, `kbs-2radio`, `kbs-1fm`, `kbs-2fm` | 해석기 `kbs`, `index: 1` |
| `mbc-sfm`, `mbc-fm4u` | 해석기 `mbcBora`, `channel: 'sfm'`·`'mfm'`. MBC 영상은 한 번에 한 채널에서만 나간다 |
| `sbs-lovefm`, `sbs-powerfm` | 해석기 `sbs`, 경로 `visuallove/visuallove4`, `visualpower/visualpower4` |
| `ebs-fm` | 해석기 `ebs`(`source`와 같음). EBS FM은 영상 스트림뿐이라 소리 재생도 같은 주소를 쓴다(03 §2.4). 소리로 들을 때 화면은 가장 낮은 화질만 받는다(07 §5) |
| `cbs-sfm` | 해석기 `cbsBora`, `channel: 'fm'` (프로그램마다 주소가 다름: `event-aac…/fm.stream`, `event-live…/cbs-event.stream`) |
| `ifm` | 고정 URL |

- 영상은 **프로그램에 따라 켜지고 꺼진다.** 2026-12-09 확인: KBS 1라디오·2라디오·2FM, SBS 2개, iFM은 종일 나오고, KBS 1FM·MBC·CBS 표준FM은 영상 프로그램 시간에만 나온다(MBC·CBS는 편성 API로 확인, KBS 1FM은 시간대별 결과로 추정). 꺼져 있을 때 KBS·MBC API는 주소를 그대로 주지만 그 주소가 404·500을 낸다.
- 그래서 영상 주소는 `resolveVideoSource`로 받는다. 주소를 받은 뒤 한 번 요청해 보고 4xx·5xx이면 `OffAirError`를 던진다(→ API 503 `offAir`).
- 영상 전용 채널: `mbc-bora`(`video: true`, 해석기 `mbcBora`, 채널 생략). 지금 영상이 나가는 MBC 채널을 처음부터 영상으로 재생한다.
- 전국 공통 채널(`regions: ['*']`): `ebs-fm`, `ebs-bandi`, `cbs-joy4u`, `kookbang`, `arirang`

## 7. 캐시 설계 (`src/api.js`, `src/cache.js`, `src/worker.js`)

| 항목 | 값 |
|---|---|
| 저장소 | Node 서버: 프로세스 메모리(`memoryStore`). Cloudflare Worker: isolate 메모리 → KV(`STREAM_CACHE`) 두 단계(아래) |
| 대상 | 해석기를 거치는 라디오 소스. 고정 URL은 캐시하지 않음. 영상 주소는 별도로 30초(아래) |
| 키 | `{채널 id}:radio` |
| 항목 | `{ url, fetchedAt, expiresAt }` (밀리초 시각). `fetchedAt`은 `fresh=1` 제한에 쓴다 |
| 유효 시간 | 주소마다 다름, 최대 12시간(아래 표) |
| 만료 처리 | 읽을 때 만료됐으면 지우고 없는 것으로 처리. KV는 `expirationTtl`로 저절로 지워짐 |
| 우회 | `fresh=1`이면 새로 발급해 덮어씀. 단, 받은 지 1분이 안 된 주소는 그대로 준다. Worker는 IP마다 1분에 10번까지(04 ADR-12) |

**Worker 저장소(`kvStore`)**

1. 읽기: isolate 메모리에 있으면 쓴다. 없으면 KV에서 읽고, 남은 시간만큼 메모리에도 둔다.
2. 쓰기: 메모리에 두고, 보관 시간이 60초 이상이면 응답을 보낸 뒤 KV에도 쓴다(`ctx.waitUntil`). KV는 60초보다 짧은 만료를 받지 않는다.
3. KV 읽기·쓰기가 실패하면(하루 쓰기 1,000번 초과 등) `[kv]` 로그만 남기고 메모리 캐시로 계속 돈다.
4. KV는 데이터센터 사이 반영이 최대 60초쯤 늦다(최종 일관성). 주소 캐시라 문제되지 않는다.

**영상 주소 캐시(`api.js`의 `videoCache`)**: 보이는 라디오와 영상 채널은 "지금 영상이 나오는지" 확인한 결과(주소 또는 영상 없음 메시지)를 메모리에 30초 둔다. 키는 `{채널 id}:bora` 또는 `{채널 id}:radio`. 프로그램이 바뀌면 30초 안에 반영된다.

유효 시간은 `src/resolvers.js`의 `cacheTtlMs(source, url)`가 정한다. 원칙은 **주소에 적힌 만료 시각까지 남은 시간의 절반, 최대 12시간**이다. 그래야 캐시에서 꺼내 주는 주소에도 원래 유효기간의 절반 이상이 남는다.

| 주소 | 만료 시각을 읽는 곳 | 주소 유효기간(2026-12-10 확인) | 보관 시간 |
|---|---|---|---|
| KBS(46개) | `Policy` 파라미터: Base64 JSON(CloudFront 서명)의 `DateLessThan` | 48시간 | 12시간 |
| EBS FM | 〃 | 24시간 | 12시간 |
| SBS(3개) | `token` 파라미터: JWT의 `exp` | 12시간 | 6시간 |
| MBC 본사(3개) | 읽을 수 없음(`_lsu_sa_`는 암호화된 토큰) | 모름 | 30분(이전 값 유지) |
| AFN(3개) | 토큰 없음(쿼리 없는 주소) | 제한 없음 | 12시간 |
| 부산MBC(2개) | 날짜코드 계산 | 자정(KST)까지 | 캐시하지 않음 |

- 쿼리에 토큰이 있는데 만료 시각을 읽지 못하면(형식이 바뀐 경우 등) 30분을 쓴다.
- 이미 만료된 주소는 보관 시간이 0이라 저장하지 않는다.
- 하루 최대 저장 횟수(= 방송사 API 호출 상한, 모든 채널을 계속 들을 때)는 약 260번이다. 30분 일괄일 때는 약 2,700번이었다. Worker에서는 이것이 KV 쓰기 횟수가 되어, 무료 한도(하루 1,000번) 안에 든다.

## 8. 브라우저 저장 데이터 (`localStorage`)

| 키 | 값 | 쓰임 |
|---|---|---|
| `radio.region` | 권역 id | 마지막으로 고른 권역. 목록에 없는 값이면 첫 권역 사용 |
| `radio.volume` | `0`~`1` 문자열 | 볼륨. 범위를 벗어나면 무시하고 기본값 0.8 |
| `radio.theme` | `light` \| `dark` \| `auto` | 화면 모드. `auto`(시스템 설정)이거나 없거나 다른 값(예전 `system` 포함)이면 OS 설정을 따른다. `index.html` `<head>`의 스크립트가 첫 화면 전에 읽는다(04 ADR-16) |
| `radio.skin` | `blue` \| `orange` | 테마(색 묶음). 없거나 다른 값이면 기본(파랑). `orange`면 `index.html` `<head>`의 스크립트가 첫 화면 전에 `<html data-skin="orange">`을 넣는다(04 ADR-31) |

저장소를 쓸 수 없는 환경(사생활 보호 모드 등)에서는 조용히 무시한다.

## 9. 데이터 변경 절차

1. `src/stations.js`에서 해당 채널 항목을 고치거나 추가한다(§2, §4 규칙).
2. `npm run check -- {id}`로 그 채널을 점검한다.
3. 서버를 다시 시작하고 브라우저에서 재생을 확인한다.

자세한 절차와 예시는 [12 운영·유지보수 가이드](12-operations-guide.md)를 따른다.

## 10. 프로그램 정보 제공자 (`src/nowplaying.js`)

| 제공자 | 옵션 | 쓰는 채널 | 가져오는 것 | 캐시 |
|---|---|---|---|---|
| `kbs` | `code`(21~26, `wink11`, `I92`), `local`(본사 `00`, 지역국은 주소 코드 앞부분) | KBS 48개 전부 | 프로그램, 진행자, 시각 | 60초 |
| `mbc` | `channel`(`STFM`·`FM4U`·`CHAM`) | `mbc-sfm`, `mbc-fm4u`, `mbc-chm` | 주간 편성표에서 KST 요일·시각으로 프로그램을 찾는다(끝 시각이 시작보다 작으면 자정까지) | 편성표 1시간 |
| `mbcBora` | 없음 | `mbc-bora` | 지금 영상이 나가는 프로그램 `제목 (채널)` | 없음 |
| `sbs` | `channel`(`S07`·`S08`·`S19`) | `sbs-powerfm`, `sbs-lovefm`, `sbs-gorealra` | 프로그램, 시각. `guest_name`은 그날 출연자라 쓰지 않는다(`host`는 늘 `null`) | 60초 |
| `tbn` | `area`(TBN 지역 코드, 03 §2.6) | TBN 13개 | 실시간 듣기 페이지 HTML의 프로그램, 진행자(`MC :`), 방송시간(끝 시각 있음). `24:00`은 `00:00` | 60초 |
| `febc` | `channel`(FEBC 플레이어의 채널 번호, 03 §2.7) | FEBC 13개 | 지금 프로그램 API의 프로그램, 진행자(`mcName`, 설교 시간에는 설교자), 시각 | 60초 |
| `cbs` | `channel`(`fm`·`musicfm`·`joy4u`) | `cbs-sfm`, `cbs-mfm`, `cbs-joy4u` | 하루 편성표에서 프로그램. 5분 뉴스·같은 제목은 `schedule`과 같은 규칙으로 합친다(`programAt`). 끝 `23:59`는 24:00 | KST 날짜 단위(`cbsBora`와 공유) |
| `schedule` | `format`(`cms`·`pohang`·`chuncheon`·`gangneung`·`bis`·`tbc`·`kbc`·`ubc`·`tjb`·`cjb`·`jibs`·`ebs`·`cbsApp`·`wbs`·`bbs`·`cpbc`·`ytn`·`tbs`·`obs`·`ifm`·`kfn`·`gugak`·`arirang`·`befm`·`ggn`·`cradio`), `url`(`{date}`·`{ymd}`·`{y}`·`{m}`·`{d}`·`{weekday}` 자리), `body`(선택, JSON 본문. 있으면 POST, 같은 자리 표시), `channel`(선택, 한 표의 여러 채널 중 하나: 국악방송 `main`·`gj`·`dj`) | 69개: 종교 14개(WBS 5, BBS 5, CPBC 4), 보도·기타 9개(YTN, TBS FM, OBS, iFM, KFN, 국악방송 3, 마포FM), 외국어 4개(TBS eFM, 아리랑, 부산영어방송, 글로벌광주방송), 지역 MBC 8곳 16개(제주·여수·대전·광주·목포·포항·강원영동·춘천, `MBC_LOCALS`의 `schedule`), 지역민방 8개(KNN 2, UBC, TBC, KBC, TJB, CJB, JIBS), EBS 2개, CBS 지역 16개(CBS 앱 API, 지역국 번호는 03 §2.5) | 홈페이지·앱 편성표 HTML·JSON(`src/schedule.js`, 03 §2). 끝 시각은 다음 프로그램의 시작(편성표에 끝 시각이 있으면 그보다 늦지 않게). 5분 이하 토막(매시 뉴스)은 앞 프로그램에 붙이고, 같은 제목(`1,2부`·`(3부)`·`1~2부`는 뗌)은 합친다. `정파`(`정파1` 등)는 쉬는 시간. `(1부)(재)`는 `(재)`만 남긴다. 끝 시각 없는 마지막 항목은 최대 2시간. 05:00 전에는 전날 편성표(00:00 시작 형식 제외) | 주소·본문·채널·날짜별 1시간(빈 목록 10분) |

- 결과 형식: `{ program: { title, host, start, end, secondsLeft } | null }`. 곡은 §10.1(2026-12-22까지는 `song`도 여기서 줬다)
- `secondsLeft`(끝날 때까지 남은 초)는 제공자가 아니라 `getNowPlaying`이 `start`·`end`로 계산한다(`secondsLeft()`). 화면은 이 시간이 지나면 다음 프로그램을 묻는다(04 ADR-21).
- 응답 캐시 `cachedJson(url, ttlMs)`(JSONP `cb(...)`도 받음)는 내보내서 §10.1이 같은 캐시를 쓴다. 같은 주소·같은 TTL이면 캐시를 함께 쓴다(KBS `onair_now` 60초).
- 진행자 이름이 제목에 이미 있으면(`2시의 데이트 안영미입니다` · 안영미) `host`를 뺀다.
- `meta`가 없는 채널 38개(편성표가 이미지·PDF인 지역 MBC 7곳과 원주 16개, 손으로 만든 고정표뿐인 JTV·G1, 자료가 없는 AFN 3, 최신 편성표가 없는 성남FM, 편성표가 이미지인 서대문FM·수원FM, 편성표 게시판이 세션을 요구하는 단원FM, 편성표를 보지 않은 공동체라디오 13곳)는 둘 다 `null`이고, 화면은 그 자리에 채널 설명을 보인다(03 §2.2·§2.3·§2.9·§2.10, 04 ADR-29).
- 새 방송사를 넣으려면 `PROVIDERS`에 함수를 추가하고 `stations.js`의 채널에 `meta`를 단다.

### 10.1 지금 나오는 곡 (`src/song.js`)

`/api/song/{id}`(05 §3.1)가 부른다. 채널의 `meta`(§10과 같은 것)로 방송사를 고른다. 출처는 03 §2.11.

| 제공자 | 곡을 주는 채널(`hasSongInfo`) | 묻는 주소 | 해석 함수 | 지금 곡으로 보는 조건 | 보이는 글자 |
|---|---|---|---|---|---|
| `mbc` | `channel` `STFM`·`FM4U`(`mbc-sfm`, `mbc-fm4u`). `CHAM`은 아님 | `https://miniapi.imbc.com/music/somitem?rtype=jsonp&callback=cb` (모든 채널 한 번에) | `mbcSong(items, channel, now)` | 그 채널 항목이 있고 `now` − `RegDate`(`YYYY-MM-DD HH:mm:ss` KST)가 10분 이하(`MBC_SONG_MAX_AGE_MS`, 같으면 포함). 방송사 시계가 조금 빨라 `RegDate`가 `now`보다 뒤여도 곡 | `SomItem` 앞의 `♬`와 공백을 떼고 앞뒤 공백 정리. 빈 글자면 없음 |
| `sbs` | 3개 모두(`S07` 파워FM, `S08` 러브FM, `S19` 고릴라M) | `https://gorealrainteraction.radio.sbs.co.kr/simple/{slug}`, slug는 S07 `powerfm`, S08 `lovefm`, S19 `gorealram` | `sbsSong(json, now)` | `json.data.playlist`가 있고, `DISPLAY_YN`이 `N`이 아니고, `now` ≤ `END_TIME` + 60초(`SONG_GRACE_SEC`) | `${SONG_TITLE} - ${ARTIST_NAME}`(각각 앞뒤 공백 정리). 제목이 비면 없음, 가수가 비면 제목만 |
| `kbs` | `local` `00`이고 `code` `21`·`22`·`23`·`25`·`26`(`kbs-1radio`, `kbs-2radio`, `kbs-3radio`, `kbs-2fm`, `kbs-hanminjok`). 1FM(24)·KBS WORLD·지역국은 아님 | 1) §10 `kbs`와 같은 `onair_now` 주소(60초 캐시)에서 `[0].schedules[0].program_code` 2) `https://kong2017.kbs.co.kr/api/mobile/select_song_list?rtype=json&program_code={코드}`. 코드가 없으면 2)를 묻지 않고 없음 | `kbsSong(json, now)` | `json.items[0]`이 있고 `now` ≤ `timestamp` + `duration`초 + 60초 | `${song_title} - ${artist}`(sbs와 같은 규칙) |
| `cbs` | 3개 모두(`channel` `fm`·`musicfm`·`joy4u` = `cbs-sfm`, `cbs-mfm`, `cbs-joy4u`). 지역 CBS(`schedule` 제공자)는 아님 | `https://appradio.cbs.co.kr/50/01/InfoCache_OnAirSong.asp?ch={n}`, n은 fm `1`, musicfm `0`, joy4u `2` | `cbsSong(json)` | `TITLE`이 앞뒤 공백을 뺀 뒤 비어 있지 않음 | `TITLE` 그대로(앞뒤 공백 정리, 이미 `제목 - 가수`) |

- **시각**: SBS `END_TIME`(숫자)·KBS `timestamp`(문자열)는 `YYYYMMDDHHmmss` KST, MBC `RegDate`는 `YYYY-MM-DD HH:mm:ss` KST다. 모두 KST(UTC+9)로 읽어 `now`(`Date`)와 비교한다. 서버 시간대와 상관없어야 한다.
- **여유 60초**: HLS로 들으면 소리가 방송보다 20~40초 늦어, 방송에서 곡이 막 끝나도 듣는 사람에게는 아직 나온다.
- **해석 함수**는 네트워크 없이 시험할 수 있게 순수 함수로 내보낸다. 받은 값의 모양이 다르면(필드 없음, `null`, 배열·글자가 아닌 값) 예외 없이 `null`을 돌려준다. 시각·길이를 읽지 못하면 지금 곡이 아니다.
- **`getSong(meta, now = new Date())`** → `Promise<string | null>`. 위 표의 주소를 `cachedJson`(§10)으로 10초(`SONG_CACHE_MS`) 캐시해 받고 해석 함수에 `now`를 넘긴다. `hasSongInfo(meta)`가 아니면 묻지 않고 `null`. 방송사 응답 오류(HTTP 오류, JSON 아님)는 예외로 올려 `/api/song`이 502로 답한다.
- **`hasSongInfo(meta)`** → boolean. 위 표의 13개만 `true`. `/api/stations`의 `hasSong`이 이 값이다(스위치가 꺼지면 `false`).
- 새 방송사를 넣으려면 해석 함수와 `getSong`의 분기, `hasSongInfo`의 조건을 더한다.
