// 채널 데이터
//
// 각 채널 항목:
//   id       고유 식별자 (API 경로에 쓰임)
//   name     화면에 보이는 이름
//   group    목록에서 묶어 보여 줄 방송사 그룹
//   regions  노출할 권역 id 목록. ['*']는 모든 권역
//   source   문자열이면 고정 스트림 URL, 객체면 resolvers.js의 해석기 설정
//   bora     (선택) 보이는 라디오(영상) 소스. source와 같은 형식
//   video    (선택) true면 기본 소스 자체가 영상 스트림
//   meta     (선택) 지금 프로그램·곡 정보를 가져올 곳. nowplaying.js의 { provider, ...옵션 }
//   freq     (자동) freq.js의 송출 주파수. [{ band: 'FM' | 'AM', value, area, region? }]. region은 전국 채널만

import { AREA_REGION, FREQ } from './freq.js';
import { REGIONS } from './regions.js';

const ALL = ['*'];

// 홈페이지 편성표로 지금 프로그램을 찾는 meta(src/schedule.js). extra: { body, channel }
const scheduleMeta = (format, url, extra = {}) => ({ meta: { provider: 'schedule', format, url, ...extra } });

const G = {
  KBS: 'KBS',
  MBC: 'MBC',
  SBS: 'SBS·지역민방',
  EBS: 'EBS',
  CBS: 'CBS',
  TBN: 'TBN 교통방송',
  NEWS: '보도·지역·기타',
  COMMUNITY: '공동체라디오',
  RELIGION: '종교방송',
  FOREIGN: '외국어방송',
};

// ---------------------------------------------------------------------------
// KBS: 방송사 API에서 토큰이 붙은 URL을 받아 온다.
// 지역국 코드는 '{지역코드}_{채널코드}' 형식이다.
// ---------------------------------------------------------------------------
// desc: 이름 아래 보이는 설명. 출처에서 확인한 내용만 적는다(출처는 doc/06 §2).
// local: false면 본사(수도권)에만 있는 채널.
const KBS_CHANNELS = {
  '1radio': { code: '21', name: '1라디오', desc: '뉴스·시사·교양', bora: true },
  '2radio': { code: '22', name: '2라디오', desc: '해피FM · 가요·오락', bora: true },
  '3radio': { code: '23', name: '3라디오', desc: '사랑의소리 · 소외계층 복지' },
  '1fm': { code: '24', name: '1FM', desc: '클래식FM · 클래식·국악', bora: true },
  '2fm': { code: '25', name: '2FM', desc: '쿨FM · 대중음악·오락', bora: true },
  hanminjok: { code: '26', name: '한민족방송', desc: '재외동포·북한 대상' },
  'world-multi': { code: 'wink11', name: 'WORLD 다국어', desc: '해외 방송 · 여러 언어' },
  'world-english': { code: 'I92', name: 'WORLD English', desc: '해외 방송 · 영어' },
};

// KBS 본사 홈페이지
const KBS_HOME = { url: 'https://radio.kbs.co.kr/', label: 'KBS 라디오 홈페이지' };
const KBS_TIMETABLE = { url: 'https://schedule.kbs.co.kr/index.html?sname=schedule&stype=table&type=radioList', label: 'KBS 라디오 편성표' };

const KBS_LOCALS = [
  { city: 'busan', name: 'KBS부산', region: 'busan', prefix: '10', channels: ['1radio', '2radio', '1fm'], home: { url: 'https://busan.kbs.co.kr/', label: 'KBS부산 홈페이지' } },
  { city: 'ulsan', name: 'KBS울산', region: 'busan', prefix: '11', channels: ['1radio'], home: { url: 'https://ulsan.kbs.co.kr/', label: 'KBS울산 홈페이지' } },
  { city: 'changwon', name: 'KBS창원', region: 'busan', prefix: '20', channels: ['1radio', '2radio', '1fm'], home: { url: 'https://changwon.kbs.co.kr/', label: 'KBS창원 홈페이지' } },
  { city: 'jinju', name: 'KBS진주', region: 'busan', prefix: '21', channels: ['1radio'], home: { url: 'https://jinju.kbs.co.kr/', label: 'KBS진주 홈페이지' } },
  { city: 'daegu', name: 'KBS대구', region: 'daegu', prefix: '30', channels: ['1radio', '2radio', '1fm'], home: { url: 'https://daegu.kbs.co.kr/', label: 'KBS대구 홈페이지' } },
  { city: 'andong', name: 'KBS안동', region: 'daegu', prefix: '31', channels: ['1radio'], home: { url: 'https://andong.kbs.co.kr/', label: 'KBS안동 홈페이지' } },
  { city: 'pohang', name: 'KBS포항', region: 'daegu', prefix: '32', channels: ['1radio'], home: { url: 'https://pohang.kbs.co.kr/', label: 'KBS포항 홈페이지' } },
  { city: 'gwangju', name: 'KBS광주', region: 'gwangju', prefix: '40', channels: ['1radio', '2radio', '1fm'], home: { url: 'https://gwangju.kbs.co.kr/', label: 'KBS광주 홈페이지' } },
  { city: 'mokpo', name: 'KBS목포', region: 'gwangju', prefix: '41', channels: ['1radio', '1fm'], home: { url: 'https://mokpo.kbs.co.kr/', label: 'KBS목포 홈페이지' } },
  { city: 'suncheon', name: 'KBS순천', region: 'gwangju', prefix: '43', channels: ['1radio'], home: { url: 'https://suncheon.kbs.co.kr/', label: 'KBS순천 홈페이지' } },
  { city: 'jeonju', name: 'KBS전주', region: 'jeonbuk', prefix: '50', channels: ['1radio', '2radio', '1fm'], home: { url: 'https://jeonju.kbs.co.kr/', label: 'KBS전주 홈페이지' } },
  { city: 'daejeon', name: 'KBS대전', region: 'daejeon', prefix: '60', channels: ['1radio', '2radio', '1fm'], home: { url: 'https://daejeon.kbs.co.kr/', label: 'KBS대전 홈페이지' } },
  { city: 'cheongju', name: 'KBS청주', region: 'chungbuk', prefix: '70', channels: ['1radio', '2radio', '1fm'], home: { url: 'https://cheongju.kbs.co.kr/', label: 'KBS청주 홈페이지' } },
  { city: 'chungju', name: 'KBS충주', region: 'chungbuk', prefix: '71', channels: ['1radio', '1fm'], home: { url: 'https://chungju.kbs.co.kr/', label: 'KBS충주 홈페이지' } },
  { city: 'chuncheon', name: 'KBS춘천', region: 'gangwon', prefix: '80', channels: ['1radio', '2radio', '1fm'], home: { url: 'https://chuncheon.kbs.co.kr/', label: 'KBS춘천 홈페이지' } },
  { city: 'gangneung', name: 'KBS강릉', region: 'gangwon', prefix: '81', channels: ['1radio', '1fm'], home: { url: 'https://gangneung.kbs.co.kr/', label: 'KBS강릉 홈페이지' } },
  { city: 'wonju', name: 'KBS원주', region: 'gangwon', prefix: '82', channels: ['1radio', '1fm'], home: { url: 'https://wonju.kbs.co.kr/', label: 'KBS원주 홈페이지' } },
  { city: 'jeju', name: 'KBS제주', region: 'jeju', prefix: '90', channels: ['1radio', '2radio', '1fm'], home: { url: 'https://jeju.kbs.co.kr/', label: 'KBS제주 홈페이지' } },
];

function kbsStations() {
  const list = Object.entries(KBS_CHANNELS).map(([key, ch]) => ({
    id: `kbs-${key}`,
    name: `KBS ${ch.name}`,
    desc: ch.desc,
    group: G.KBS,
    regions: ['seoul'],
    source: { resolver: 'kbs', code: ch.code },
    home: KBS_HOME,
    timetable: KBS_TIMETABLE,
    ...(ch.bora && { bora: { resolver: 'kbs', code: ch.code, index: 1 } }),
    meta: { provider: 'kbs', code: ch.code, local: '00' },
  }));

  for (const local of KBS_LOCALS) {
    for (const key of local.channels) {
      const ch = KBS_CHANNELS[key];
      list.push({
        id: `kbs-${key}-${local.city}`,
        name: `${local.name} ${ch.name}`,
        desc: ch.desc,
        group: G.KBS,
        regions: [local.region],
        source: { resolver: 'kbs', code: `${local.prefix}_${ch.code}` },
        home: local.home,
        meta: { provider: 'kbs', code: ch.code, local: local.prefix },
      });
    }
  }
  return list;
}

// ---------------------------------------------------------------------------
// MBC: 본사는 API로 토큰 URL을 받고, 부산MBC는 날짜코드로 URL을 만든다.
// 나머지 지역 MBC는 고정 URL이다.
// schedule: 지금 프로그램을 찾을 편성표(src/schedule.js). 편성표가 이미지·PDF인 곳은 없다.
// ---------------------------------------------------------------------------
const MBC_LOCALS = [
  {
    city: 'busan', name: '부산MBC', region: 'busan',
    sfm: { resolver: 'busanMbc', kind: 'AM' },
    fm4u: { resolver: 'busanMbc', kind: 'FM' },
    home: { url: 'https://busanmbc.co.kr/03_rad/rad01.asp', label: '부산MBC 라디오 홈페이지' },
    timetable: { sfm: { url: 'https://busanmbc.co.kr/06_oar/oar05.asp', label: '부산MBC 표준FM 편성표' }, fm4u: { url: 'https://busanmbc.co.kr/06_oar/oar06.asp', label: '부산MBC FM4U 편성표' } },
  },
  {
    city: 'ulsan', name: '울산MBC', region: 'busan',
    sfm: 'https://5ddfd163bd00d.streamlock.net/STDFM/STDFM/playlist.m3u8',
    fm4u: 'https://5ddfd163bd00d.streamlock.net/FM4U/FM4U/playlist.m3u8',
    home: { url: 'https://www.usmbc.co.kr/RadioProgram', label: '울산MBC 라디오 홈페이지' },
    timetable: { sfm: { url: 'https://www.usmbc.co.kr/StandardFMProgramming', label: '울산MBC 표준FM 편성표' }, fm4u: { url: 'https://www.usmbc.co.kr/FM4UProgramming', label: '울산MBC FM4U 편성표' } },
  },
  {
    city: 'changwon', name: 'MBC경남', region: 'busan',
    sfm: 'https://wowza.mbcgn.kr/MBCFM/TV2.stream/playlist.m3u8',
    fm4u: 'https://wowza.mbcgn.kr/MBCFM4U/TV3.stream/playlist.m3u8',
    home: { url: 'https://mbcgn.kr/index.asp', label: 'MBC경남 홈페이지' },
    timetable: { sfm: { url: 'https://mbcgn.kr/03_rad/rad05.asp', label: 'MBC경남 표준FM 편성표' }, fm4u: { url: 'https://mbcgn.kr/03_rad/rad06.asp', label: 'MBC경남 FM4U 편성표' } },
  },
  {
    city: 'daegu', name: '대구MBC', region: 'daegu',
    sfm: 'https://5ee1ec6f32118.streamlock.net/amradio/am/playlist.m3u8',
    fm4u: 'https://5ee1ec6f32118.streamlock.net/fmradio/fm/playlist.m3u8',
    home: { url: 'https://dgmbc.com/', label: '대구MBC 홈페이지' },
    timetable: { sfm: { url: 'https://dgmbc.com/FMTimetable', label: '대구MBC 표준FM 편성표' }, fm4u: { url: 'https://dgmbc.com/FM4UTimetable', label: '대구MBC FM4U 편성표' } },
  },
  {
    city: 'andong', name: '안동MBC', region: 'daegu',
    sfm: 'https://live.andongmbc.co.kr/live/amlive/playlist.m3u8',
    fm4u: 'https://live.andongmbc.co.kr/live/fmlive/playlist.m3u8',
    home: { url: 'https://andongmbc.co.kr/', label: '안동MBC 홈페이지' },
    timetable: { sfm: { url: 'https://andongmbc.co.kr/main/radio/radioTable.php', label: '안동MBC 라디오 편성표' }, fm4u: { url: 'https://andongmbc.co.kr/main/radio/radioTable.php', label: '안동MBC 라디오 편성표' } },
  },
  {
    city: 'pohang', name: '포항MBC', region: 'daegu',
    sfm: 'http://stream.yubinet.com:1935/live/_definst_/Radio_Am/playlist.m3u8',
    fm4u: 'http://stream.yubinet.com:1935/live/_definst_/Radio_Fm/playlist.m3u8',
    schedule: {
      format: 'pohang',
      sfm: 'https://www.phmbc.co.kr/www/support/scheduler/scheduler_fm?date={date}',
      fm4u: 'https://www.phmbc.co.kr/www/support/scheduler/scheduler_fm4u?date={date}',
    },
    home: { url: 'https://www.phmbc.co.kr/', label: '포항MBC 홈페이지' },
    timetable: { sfm: { url: 'https://www.phmbc.co.kr/www/support/scheduler/scheduler_fm', label: '포항MBC 표준FM 편성표' }, fm4u: { url: 'https://www.phmbc.co.kr/www/support/scheduler/scheduler_fm4u', label: '포항MBC FM4U 편성표' } },
  },
  {
    city: 'gwangju', name: '광주MBC', region: 'gwangju',
    sfm: 'https://media.kjmbc.co.kr/hls/amlive/GWANGJU-MBC-AM/playlist.m3u8',
    fm4u: 'https://media.kjmbc.co.kr/hls/fmlive/GWANGJU-MBC-FM/playlist.m3u8',
    schedule: {
      format: 'cms',
      sfm: 'https://kjmbc.co.kr/Timetable/FM/{date}',
      fm4u: 'https://kjmbc.co.kr/Timetable/FM4U/{date}',
    },
    home: { url: 'https://kjmbc.co.kr/', label: '광주MBC 홈페이지' },
    timetable: { sfm: { url: 'https://kjmbc.co.kr/Timetable/FM', label: '광주MBC 표준FM 편성표' }, fm4u: { url: 'https://kjmbc.co.kr/Timetable/FM4U', label: '광주MBC FM4U 편성표' } },
  },
  {
    city: 'mokpo', name: '목포MBC', region: 'gwangju',
    sfm: 'https://vod.mpmbc.co.kr/live/encoder-am/playlist.m3u8',
    fm4u: 'https://vod.mpmbc.co.kr/live/encoder-fm/playlist.m3u8',
    schedule: {
      format: 'cms',
      sfm: 'https://www.mpmbc.co.kr/FirstFM/FM/{date}',
      fm4u: 'https://www.mpmbc.co.kr/2ndFM/FM4U/{date}',
    },
    home: { url: 'https://www.mpmbc.co.kr/', label: '목포MBC 홈페이지' },
    timetable: { sfm: { url: 'https://www.mpmbc.co.kr/FirstFM', label: '목포MBC 표준FM 편성표' }, fm4u: { url: 'https://www.mpmbc.co.kr/2ndFM', label: '목포MBC FM4U 편성표' } },
  },
  {
    city: 'yeosu', name: '여수MBC', region: 'gwangju',
    sfm: `https://5c3639aa99149.streamlock.net/${encodeURIComponent('표준FM')}/${encodeURIComponent('표준FM')}/playlist.m3u8`,
    fm4u: 'https://5c3639aa99149.streamlock.net/FM4U/FM4U/playlist.m3u8',
    schedule: {
      format: 'cms',
      sfm: 'https://ysmbc.co.kr/FMTimetable/FM/{date}',
      fm4u: 'https://ysmbc.co.kr/FM4UTimetable/FM4U/{date}',
    },
    home: { url: 'https://ysmbc.co.kr/', label: '여수MBC 홈페이지' },
    timetable: { sfm: { url: 'https://ysmbc.co.kr/FMTimetable', label: '여수MBC 표준FM 편성표' }, fm4u: { url: 'https://ysmbc.co.kr/FM4UTimetable', label: '여수MBC FM4U 편성표' } },
  },
  {
    city: 'jeonju', name: '전주MBC', region: 'jeonbuk',
    sfm: 'https://live.jmbc.co.kr/live/am_live.m3u8',
    fm4u: 'https://live.jmbc.co.kr/live/fm_live.m3u8',
    home: { url: 'https://www.jmbc.co.kr/', label: '전주MBC 홈페이지' },
    timetable: { sfm: { url: 'https://www.jmbc.co.kr/schedule/sfm', label: '전주MBC 표준FM 편성표' }, fm4u: { url: 'https://www.jmbc.co.kr/schedule/fm4u', label: '전주MBC FM4U 편성표' } },
  },
  {
    city: 'daejeon', name: '대전MBC', region: 'daejeon',
    sfm: 'https://ns1.tjmbc.co.kr/live_am/live_am.stream/playlist.m3u8',
    fm4u: 'https://ns1.tjmbc.co.kr/live_fm/live_fm.stream/playlist.m3u8',
    schedule: {
      format: 'cms',
      sfm: 'https://tjmbc.co.kr/StandardFM/FM/{date}',
      fm4u: 'https://tjmbc.co.kr/StandardFM/FM4U/{date}',
    },
    home: { url: 'https://tjmbc.co.kr/', label: '대전MBC 홈페이지' },
    timetable: { sfm: { url: 'https://tjmbc.co.kr/StandardFM', label: '대전MBC 표준FM 편성표' }, fm4u: { url: 'https://tjmbc.co.kr/FM4U', label: '대전MBC FM4U 편성표' } },
  },
  {
    city: 'cheongju', name: 'MBC충북', region: 'chungbuk',
    sfm: 'https://mbccbp.coreit.co.kr/radio_stfm/myStream.sdp/playlist.m3u8',
    fm4u: 'https://mbccbp.coreit.co.kr/radio_fm/myStream.sdp/playlist.m3u8',
    home: { url: 'https://mbccb.co.kr/rb/?r=home&c=75', label: 'MBC충북 라디오 홈페이지' },
    timetable: { sfm: { url: 'https://mbccb.co.kr/rb/?r=home&c=78/109/668/798', label: 'MBC충북 표준FM 편성표' }, fm4u: { url: 'https://mbccb.co.kr/rb/?r=home&c=78/109/668/797', label: 'MBC충북 FM4U 편성표' } },
  },
  {
    city: 'chuncheon', name: '춘천MBC', region: 'gangwon',
    sfm: 'https://stream.chmbc.co.kr/radio1/fm1_aac/playlist.m3u8',
    fm4u: 'https://stream.chmbc.co.kr/live_radio2/fm1/playlist.m3u8',
    schedule: {
      format: 'chuncheon',
      sfm: 'https://chmbc.co.kr/guide2/channel/radio2/date/{date}',
      fm4u: 'https://chmbc.co.kr/guide2/channel/radio/date/{date}',
    },
    home: { url: 'https://www.chmbc.co.kr/', label: '춘천MBC 홈페이지' },
    timetable: { sfm: { url: 'https://www.chmbc.co.kr/guide2/channel/radio2', label: '춘천MBC 표준FM 편성표' }, fm4u: { url: 'https://www.chmbc.co.kr/guide2/channel/radio', label: '춘천MBC FM4U 편성표' } },
  },
  {
    city: 'wonju', name: '원주MBC', region: 'gangwon',
    sfm: 'http://live.wjmbc.co.kr:1935/fm2/fm2/playlist.m3u8',
    fm4u: 'http://live.wjmbc.co.kr:1935/fm989/fm989/playlist.m3u8',
    home: { url: 'https://www.wjmbc.co.kr/', label: '원주MBC 홈페이지' },
    timetable: { sfm: { url: 'https://www.wjmbc.co.kr/radio/am.html', label: '원주MBC 표준FM 편성표' }, fm4u: { url: 'https://www.wjmbc.co.kr/radio/fm.html', label: '원주MBC FM4U 편성표' } },
  },
  {
    city: 'gangneung', name: 'MBC강원영동', region: 'gangwon',
    sfm: 'http://123.254.72.24:1935/amlive/livestream/playlist.m3u8',
    fm4u: 'http://123.254.72.24:1935/fmlive/livestream/playlist.m3u8',
    schedule: {
      format: 'gangneung',
      sfm: 'https://www.mbceg.co.kr/schedule/cp_depart?g=am&d={weekday}&a=g',
      fm4u: 'https://www.mbceg.co.kr/schedule/cp_depart?g=fm&d={weekday}&a=g',
    },
    home: { url: 'https://www.mbceg.co.kr/', label: 'MBC강원영동 홈페이지' },
    timetable: { sfm: { url: 'https://www.mbceg.co.kr/schedule/cp_depart?g=am&a=g', label: 'MBC강원영동 표준FM 편성표' }, fm4u: { url: 'https://www.mbceg.co.kr/schedule/cp_depart?g=fm&a=g', label: 'MBC강원영동 FM4U 편성표' } },
  },
  {
    city: 'jeju', name: '제주MBC', region: 'jeju',
    sfm: 'https://onairfm.jejumbc.com/hls/onairfmjejumbc/index.m3u8',
    fm4u: 'https://onairsfm.jejumbc.com/hls/onairsfmjejumbc/1_2/index.m3u8',
    schedule: {
      format: 'cms',
      sfm: 'https://jejumbc.com/FMTimetable/FM/{date}',
      fm4u: 'https://jejumbc.com/FMTimetable/FM4U/{date}',
    },
    home: { url: 'https://jejumbc.com/', label: '제주MBC 홈페이지' },
    timetable: { sfm: { url: 'https://jejumbc.com/FMTimetable', label: '제주MBC 표준FM 편성표' }, fm4u: { url: 'https://jejumbc.com/FM4UTimetable', label: '제주MBC FM4U 편성표' } },
  },
];

const MBC_HOME = { url: 'https://www.imbc.com/broad/radio/', label: 'MBC 라디오 홈페이지' };

// desc는 KBS와 같은 규칙. 지역 MBC도 같은 설명을 쓴다.
const MBC_DESC = {
  sfm: '종합',
  fm4u: '대중음악·연예오락',
  chm: '24시간 논스톱 음악',
  bora: '표준FM·FM4U 영상',
};

const localMeta = ({ schedule }, channel) => (schedule ? scheduleMeta(schedule.format, schedule[channel]) : {});

function mbcStations() {
  const list = [
    {
      id: 'mbc-sfm', name: 'MBC 표준FM', desc: MBC_DESC.sfm, group: G.MBC, regions: ['seoul'],
      source: { resolver: 'mbc', channel: 'sfm' }, bora: { resolver: 'mbcBora', channel: 'sfm' },
      home: MBC_HOME,
      timetable: { url: 'https://schedule.imbc.com/schedule.html?chcode=FM', label: 'MBC 표준FM 편성표' },
      meta: { provider: 'mbc', channel: 'STFM' },
    },
    {
      id: 'mbc-fm4u', name: 'MBC FM4U', desc: MBC_DESC.fm4u, group: G.MBC, regions: ['seoul'],
      source: { resolver: 'mbc', channel: 'mfm' }, bora: { resolver: 'mbcBora', channel: 'mfm' },
      home: MBC_HOME,
      timetable: { url: 'https://schedule.imbc.com/schedule.html?chcode=FM4U', label: 'MBC FM4U 편성표' },
      meta: { provider: 'mbc', channel: 'FM4U' },
    },
    {
      id: 'mbc-chm', name: 'MBC 올댓뮤직', desc: MBC_DESC.chm, group: G.MBC, regions: ['seoul'],
      source: { resolver: 'mbc', channel: 'chm' }, home: MBC_HOME,
      timetable: { url: 'https://schedule.imbc.com/schedule.html?chcode=ALLTHAT&c=5', label: 'MBC 올댓뮤직 편성표' },
      meta: { provider: 'mbc', channel: 'CHAM' },
    },
    {
      // 표준FM·FM4U 중 지금 영상이 나가는 쪽을 보여 준다.
      id: 'mbc-bora', name: 'MBC 보이는 라디오', desc: MBC_DESC.bora, group: G.MBC, regions: ['seoul'],
      source: { resolver: 'mbcBora' }, video: true, home: MBC_HOME,
      timetable: { url: 'https://www.imbc.com/broad/radio/special_vod/viewradio/index.html', label: 'MBC 보이는 라디오 편성표' },
      meta: { provider: 'mbcBora' },
    },
  ];
  for (const local of MBC_LOCALS) {
    list.push(
      {
        id: `mbc-sfm-${local.city}`, name: `${local.name} 표준FM`, desc: MBC_DESC.sfm,
        group: G.MBC, regions: [local.region], source: local.sfm, home: local.home, timetable: local.timetable.sfm,
        ...localMeta(local, 'sfm'),
      },
      {
        id: `mbc-fm4u-${local.city}`, name: `${local.name} FM4U`, desc: MBC_DESC.fm4u,
        group: G.MBC, regions: [local.region], source: local.fm4u, home: local.home, timetable: local.timetable.fm4u,
        ...localMeta(local, 'fm4u'),
      },
    );
  }
  return list;
}

// ---------------------------------------------------------------------------
// SBS와 지역민방
// ---------------------------------------------------------------------------
const sbsApi = (path) => ({ resolver: 'sbs', path });

// desc는 KBS와 같은 규칙. 지역민방 FM은 SBS 파워FM 네트워크다(KNN 러브FM은 러브FM 네트워크).
const SBS_DESC = {
  powerfm: '연예오락·대중음악',
  lovefm: '종합',
  gorealra: '논스톱 음악',
  powerNet: 'SBS 파워FM 네트워크',
  loveNet: 'SBS 러브FM 네트워크',
};

// 지역민방 편성표. 편성표가 주간 고정표뿐인 JTV·G1은 없다.
const bisKnn = (ch) => `http://bis.knn.co.kr/out/BpSchDayListActionM.do?apiYn=Y&searchConChId=${ch}&searchConSchDt={ymd}`;

const KNN_HOME = { url: 'https://www.knn.co.kr/radio', label: 'KNN 라디오 홈페이지' };
const KNN_TIMETABLE = { url: 'https://www.knn.co.kr/schedule', label: 'KNN 라디오 편성표' };
const SBS_HOME = { url: 'https://www.sbs.co.kr/radio', label: 'SBS 라디오 홈페이지' };

const SBS_STATIONS = [
  {
    id: 'sbs-powerfm', name: 'SBS 파워FM', desc: SBS_DESC.powerfm, regions: ['seoul'],
    source: sbsApi('powerpc/powerfm'), bora: sbsApi('visualpower/visualpower4'),
    home: SBS_HOME,
    timetable: { url: 'https://www.sbs.co.kr/schedule/index.html?type=ra&channel=Power', label: 'SBS 파워FM 편성표' },
    meta: { provider: 'sbs', channel: 'S07' },
  },
  {
    id: 'sbs-lovefm', name: 'SBS 러브FM', desc: SBS_DESC.lovefm, regions: ['seoul'],
    source: sbsApi('lovepc/lovefm'), bora: sbsApi('visuallove/visuallove4'),
    home: SBS_HOME,
    timetable: { url: 'https://www.sbs.co.kr/schedule/index.html?type=ra&channel=Love', label: 'SBS 러브FM 편성표' },
    meta: { provider: 'sbs', channel: 'S08' },
  },
  {
    id: 'sbs-gorealra', name: 'SBS 고릴라M', desc: SBS_DESC.gorealra, regions: ['seoul'],
    source: sbsApi('sbsdmbpc/sbsdmb'), home: SBS_HOME,
    timetable: { url: 'https://www.sbs.co.kr/schedule/index.html?type=ra&channel=DMB+Radio', label: 'SBS 고릴라M 편성표' },
    meta: { provider: 'sbs', channel: 'S19' },
  },
  {
    id: 'knn-powerfm', name: 'KNN 파워FM', desc: SBS_DESC.powerNet, regions: ['busan'],
    source: 'https://stream1.knn.co.kr/hls/lb9ezl87d37uu0vy65bb_pfm/index.m3u8',
    home: KNN_HOME,
    timetable: KNN_TIMETABLE,
    ...scheduleMeta('bis', bisKnn('00002')),
  },
  {
    id: 'knn-lovefm', name: 'KNN 러브FM', desc: SBS_DESC.loveNet, regions: ['busan'],
    source: 'https://stream1.knn.co.kr/hls/b3y26uu6471k8tes9w7h_lfm/index.m3u8',
    home: KNN_HOME,
    timetable: KNN_TIMETABLE,
    ...scheduleMeta('bis', bisKnn('00004')),
  },
  {
    id: 'ubc-greenfm', name: 'UBC 그린FM', desc: SBS_DESC.powerNet, regions: ['busan'],
    source: 'https://stream.ubc.co.kr/hls/ubcfmstream/index.m3u8',
    home: { url: 'https://www.ubc.co.kr/radio/', label: 'UBC 라디오 홈페이지' },
    timetable: { url: 'https://www.ubc.co.kr/schedule/radio/', label: 'UBC 그린FM 편성표' },
    ...scheduleMeta('ubc', 'https://www.ubc.co.kr/api/broadcast/schedule/?type=RADIO&date={ymd}'),
  },
  {
    id: 'tbc-dreamfm', name: 'TBC 드림FM', desc: SBS_DESC.powerNet, regions: ['daegu'],
    source: 'http://203.251.91.122:1935/on-air-Backup/fm/playlist.m3u8',
    home: { url: 'https://www.tbc.co.kr/fm/?mid=3', label: 'TBC 라디오 홈페이지' },
    timetable: { url: 'https://www.tbc.co.kr/schedule/?mid=7_181', label: 'TBC 드림FM 편성표' },
    ...scheduleMeta('tbc', 'https://www.tbc.co.kr/schedule/?mid=7_181&sYear={y}&sMonth={m}&sDate={d}'),
  },
  {
    id: 'kbc-myfm', name: 'KBC 마이FM', desc: SBS_DESC.powerNet, regions: ['gwangju'],
    source: 'https://vod.ikbc.co.kr/KBCFM/kbcra_aac/playlist.m3u8',
    home: { url: 'https://www.ikbc.co.kr/radio/main', label: 'KBC 라디오 홈페이지' },
    timetable: { url: 'https://www.ikbc.co.kr/schedule/fm', label: 'KBC 마이FM 편성표' },
    ...scheduleMeta('kbc', 'https://www.ikbc.co.kr/schedule/fm?date={ymd}'),
  },
  {
    id: 'jtv-magicfm', name: 'JTV 매직FM', desc: SBS_DESC.powerNet, regions: ['jeonbuk'],
    source: 'http://61.85.197.53:1935/jtv_radio/myStream/playlist.m3u8',
    home: { url: 'https://www.jtv.co.kr/page/radio-main.php', label: 'JTV 라디오 홈페이지' },
    timetable: { url: 'https://www.jtv.co.kr/page/00027.php?t=radio', label: 'JTV 매직FM 편성표' },
  },
  {
    id: 'tjb-powerfm', name: 'TJB 파워FM', desc: SBS_DESC.powerNet, regions: ['daejeon'],
    source: 'https://vod.tjb.co.kr/radiolive/_definst_/radio_64k/playlist.m3u8',
    home: { url: 'https://www.tjb.co.kr/sub020301', label: 'TJB 라디오 홈페이지' },
    timetable: { url: 'https://www.tjb.co.kr/sub0502', label: 'TJB 파워FM 편성표' },
    ...scheduleMeta('tjb', 'https://www.tjb.co.kr/sub0502'),
  },
  {
    id: 'cjb-joyfm', name: 'CJB 조이FM', desc: SBS_DESC.powerNet, regions: ['chungbuk'],
    source: 'https://wowza1.cjb.co.kr/live/cjbradio/playlist.m3u8',
    home: { url: 'https://www.cjb.co.kr/home/sub.php?menukey=299', label: 'CJB 라디오 홈페이지' },
    timetable: { url: 'https://www.cjb.co.kr/home/sub.php?menukey=390', label: 'CJB 조이FM 편성표' },
    ...scheduleMeta('cjb', 'https://www.cjb.co.kr/base/php/onair_ajax.php?mod=radio&moveDate={date}'),
  },
  {
    id: 'g1-freshfm', name: 'G1 프레쉬FM', desc: SBS_DESC.powerNet, regions: ['gangwon'],
    source: 'http://61.82.49.4:1935/fm/_definst_/myStream/playlist.m3u8',
    home: { url: 'https://www.g1tv.co.kr/radio/?mid=16', label: 'G1 라디오 홈페이지' },
    timetable: { url: 'https://www.g1tv.co.kr/schedule/?mid=165_167', label: 'G1 프레쉬FM 편성표' },
  },
  {
    id: 'jibs-newpowerfm', name: 'JIBS 뉴파워FM', desc: SBS_DESC.powerNet, regions: ['jeju'],
    source: 'http://123.140.197.22/stream/2/play.m3u8',
    home: { url: 'https://www.jibs.co.kr/radio/viewRadioMain?channelId=0', label: 'JIBS 라디오 홈페이지' },
    timetable: { url: 'https://www.jibs.co.kr/timetable/timetableMain?lch_id=2', label: 'JIBS 뉴파워FM 편성표' },
    ...scheduleMeta('jibs', 'https://media.jibs.co.kr/api/v1/live/schedule?work_date={date}&lch_id=2'),
  },
].map((s) => ({ ...s, group: G.SBS }));

// ---------------------------------------------------------------------------
// EBS
// ---------------------------------------------------------------------------
// EBS FM은 소리 전용 주소가 없다(보이는 라디오 영상뿐). 그래서 같은 주소를 bora로도 쓴다.
// desc는 KBS와 같은 규칙.
const ebsFm = { resolver: 'ebs', fallback: 'https://ebsonair.ebs.co.kr/fmradiofamilypc/familypc1m/playlist.m3u8' };
const ebsSchedule = (ch) => `https://5dang.ebs.co.kr/onair/scheduleNew.json?channelCodeString=${ch}&mode=newlist`;

const EBS_HOME = { url: 'https://www.ebs.co.kr/radio', label: 'EBS 라디오 홈페이지' };

const EBS_STATIONS = [
  {
    id: 'ebs-fm', name: 'EBS FM', desc: '어학·교육·교양', regions: ALL,
    source: ebsFm, bora: ebsFm, home: EBS_HOME,
    timetable: { url: 'https://www.ebs.co.kr/schedule?channelCd=RADIO&onor=RADIO', label: 'EBS FM 편성표' },
    ...scheduleMeta('ebs', ebsSchedule('RADIO')),
  },
  {
    id: 'ebs-bandi', name: 'EBS 반디', desc: '외국어 전문', regions: ALL,
    source: 'https://ebsonair.ebs.co.kr/cloud1/iradio/playlist.m3u8', home: EBS_HOME,
    timetable: { url: 'https://www.ebs.co.kr/schedule?channelCd=IRADIO&onor=IRADIO', label: 'EBS 반디 편성표' },
    ...scheduleMeta('ebs', ebsSchedule('IRADIO')),
  },
].map((s) => ({ ...s, group: G.EBS }));

// ---------------------------------------------------------------------------
// CBS: 라디오는 모두 고정 URL (m-aac.cbs.co.kr/{경로}/_definst_/{경로}.stream/playlist.m3u8)
// 표준FM 보이는 라디오는 프로그램마다 주소가 달라 편성표에서 고른다(cbsBora).
// 지역국 편성은 CBS 앱 API의 요일별 편성표다. station: 지역국 번호, ch: 1 표준FM | 0 음악FM
// ---------------------------------------------------------------------------
const cbsUrl = (path, stream = path) => `https://m-aac.cbs.co.kr/${path}/_definst_/${stream}.stream/playlist.m3u8`;
// desc는 KBS와 같은 규칙. 지역국도 같은 설명을 쓴다.
const CBS_DESC = { sfm: '시사·교양·종교', mfm: '대중음악', joy4u: '크리스천 음악' };
const cbsLocal = (station, ch = 1) =>
  scheduleMeta('cbsApp', `https://appradio.cbs.co.kr/51/GetInfo_ProgSchedule.asp?station=${station}&ch=${ch}&fetchDate={date}`);

const CBS_HOME = { url: 'https://www.cbs.co.kr/radio', label: 'CBS 라디오 홈페이지' };

const CBS_STATIONS = [
  {
    id: 'cbs-sfm', name: 'CBS 표준FM', regions: ['seoul'],
    source: cbsUrl('mweb_cbs981', 'cbs981'),
    bora: { resolver: 'cbsBora', channel: 'fm' },
    home: CBS_HOME,
    timetable: { url: 'https://www.cbs.co.kr/schedule?type=fm', label: 'CBS 표준FM 편성표' },
    meta: { provider: 'cbs', channel: 'fm' },
  },
  {
    id: 'cbs-mfm', name: 'CBS 음악FM', regions: ['seoul'],
    source: cbsUrl('mweb_cbs939', 'cbs939'), home: CBS_HOME,
    timetable: { url: 'https://www.cbs.co.kr/schedule?type=musicFm', label: 'CBS 음악FM 편성표' },
    meta: { provider: 'cbs', channel: 'musicfm' },
  },
  {
    id: 'cbs-joy4u', name: 'CBS JOY4U', regions: ALL,
    source: cbsUrl('mweb_cbscmc', 'cbscmc'), home: CBS_HOME,
    timetable: { url: 'https://www.cbs.co.kr/schedule?type=joy4u', label: 'CBS JOY4U 편성표' },
    meta: { provider: 'cbs', channel: 'joy4u' },
  },
  // 부산은 서울과 번호가 반대다(busan939 = 표준FM). 부산CBS 플레이어와 같다.
  { id: 'cbs-sfm-busan', name: '부산CBS 표준FM', regions: ['busan'], source: cbsUrl('busan939'), home: { url: 'https://bscbs.co.kr/weekly_schedule', label: '부산CBS 라디오 홈페이지' }, timetable: { url: 'https://bscbs.co.kr/weekly_schedule', label: '부산CBS 라디오 편성표' }, ...cbsLocal(2) },
  { id: 'cbs-mfm-busan', name: '부산CBS 음악FM', regions: ['busan'], source: cbsUrl('busan981'), home: { url: 'https://bscbs.co.kr/weekly_schedule', label: '부산CBS 라디오 홈페이지' }, timetable: { url: 'https://bscbs.co.kr/weekly_schedule', label: '부산CBS 라디오 편성표' }, ...cbsLocal(2, 0) },
  { id: 'cbs-sfm-ulsan', name: '울산CBS 표준FM', regions: ['busan'], source: cbsUrl('ulsan'), home: { url: 'https://uscbs.co.kr/weekly_schedule', label: '울산CBS 라디오 홈페이지' }, timetable: { url: 'https://uscbs.co.kr/weekly_schedule', label: '울산CBS 라디오 편성표' }, ...cbsLocal(13) },
  { id: 'cbs-sfm-gyeongnam', name: '경남CBS 표준FM', regions: ['busan'], source: cbsUrl('gyeongnam'), home: { url: 'https://gncbs.co.kr/weekly_schedule', label: '경남CBS 라디오 홈페이지' }, timetable: { url: 'https://gncbs.co.kr/weekly_schedule', label: '경남CBS 라디오 편성표' }, ...cbsLocal(9) },
  { id: 'cbs-sfm-daegu', name: '대구CBS 표준FM', regions: ['daegu'], source: cbsUrl('daegu'), home: { url: 'https://dgcbs.com/radio', label: '대구CBS 라디오 홈페이지' }, timetable: { url: 'https://dgcbs.com/weekly_schedule', label: '대구CBS 라디오 편성표' }, ...cbsLocal(1) },
  { id: 'cbs-mfm-daegu', name: '대구CBS 음악FM', regions: ['daegu'], source: cbsUrl('daegu939'), home: { url: 'https://dgcbs.com/radio', label: '대구CBS 라디오 홈페이지' }, timetable: { url: 'https://dgcbs.com/weekly_schedule', label: '대구CBS 라디오 편성표' }, ...cbsLocal(1, 0) },
  { id: 'cbs-sfm-pohang', name: '포항CBS 표준FM', regions: ['daegu'], source: cbsUrl('pohang'), home: { url: 'https://phcbs.co.kr/', label: '포항CBS 홈페이지' }, timetable: { url: 'https://phcbs.co.kr/pairing_standardFm', label: '포항CBS 표준FM 편성표' }, ...cbsLocal(8) },
  { id: 'cbs-sfm-gwangju', name: '광주CBS 표준FM', regions: ['gwangju'], source: cbsUrl('gwangju'), home: { url: 'https://gjcbs.co.kr/weekly_schedule', label: '광주CBS 라디오 홈페이지' }, timetable: { url: 'https://gjcbs.co.kr/weekly_schedule', label: '광주CBS 라디오 편성표' }, ...cbsLocal(3) },
  { id: 'cbs-mfm-gwangju', name: '광주CBS 음악FM', regions: ['gwangju'], source: cbsUrl('gwangju939'), home: { url: 'https://gjcbs.co.kr/weekly_schedule', label: '광주CBS 라디오 홈페이지' }, timetable: { url: 'https://gjcbs.co.kr/weekly_schedule', label: '광주CBS 라디오 편성표' }, ...cbsLocal(3, 0) },
  { id: 'cbs-sfm-jeonnam', name: '전남CBS 표준FM', regions: ['gwangju'], source: cbsUrl('jeonnam'), home: { url: 'https://jncbs.co.kr/weekly_schedule', label: '전남CBS 라디오 홈페이지' }, timetable: { url: 'https://jncbs.co.kr/weekly_schedule', label: '전남CBS 라디오 편성표' }, ...cbsLocal(12) },
  { id: 'cbs-sfm-jeonbuk', name: '전북CBS 표준FM', regions: ['jeonbuk'], source: cbsUrl('jeonbuk'), home: { url: 'https://jbcbs.co.kr/weekly_schedule', label: '전북CBS 라디오 홈페이지' }, timetable: { url: 'https://www.jbcbs.co.kr/week_schedule', label: '전북CBS 라디오 편성표' }, ...cbsLocal(4) },
  { id: 'cbs-sfm-daejeon', name: '대전CBS 표준FM', regions: ['daejeon'], source: cbsUrl('daejeon'), home: { url: 'https://djcbs.co.kr/weekly_schedule', label: '대전CBS 라디오 홈페이지' }, timetable: { url: 'https://djcbs.co.kr/weekly_schedule', label: '대전CBS 라디오 편성표' }, ...cbsLocal(7) },
  { id: 'cbs-sfm-cheongju', name: '충북CBS 표준FM', regions: ['chungbuk'], source: cbsUrl('cheongju'), home: { url: 'https://cjcbs.co.kr/weekly_schedule', label: '충북CBS 라디오 홈페이지' }, timetable: { url: 'https://cjcbs.co.kr/weekly_schedule', label: '충북CBS 라디오 편성표' }, ...cbsLocal(5) },
  { id: 'cbs-sfm-chuncheon', name: '강원CBS 표준FM', regions: ['gangwon'], source: cbsUrl('chuncheon'), home: { url: 'https://gwcbs.co.kr/', label: '강원CBS 홈페이지' }, timetable: { url: 'https://gwcbs.co.kr/62', label: '강원CBS 라디오 편성표' }, ...cbsLocal(6) },
  { id: 'cbs-sfm-youngdong', name: '강원영동CBS 표준FM', regions: ['gangwon'], source: cbsUrl('youngdong'), home: { url: 'http://yd.local.cbs.co.kr/radio/program.asp', label: '강원영동CBS 라디오 홈페이지' }, timetable: { url: 'http://yd.local.cbs.co.kr/radio/timetable.asp', label: '강원영동CBS 표준FM 편성표' }, ...cbsLocal(11) },
  { id: 'cbs-sfm-jeju', name: '제주CBS 표준FM', regions: ['jeju'], source: cbsUrl('jeju'), home: { url: 'https://jjcbs.co.kr/weekly_schedule', label: '제주CBS 라디오 홈페이지' }, timetable: { url: 'https://jjcbs.co.kr/weekly_schedule', label: '제주CBS 라디오 편성표' }, ...cbsLocal(10) },
].map((s) => ({ ...s, desc: CBS_DESC[s.id.split('-')[1]], group: G.CBS })); // id: cbs-{sfm|mfm|joy4u}[-지역]

const tbnTimetable = (area, name) => ({ url: `https://www.tbn.or.kr/broadcast/program.tbn?BOARD_ID=P001&page_code=${area}&area_code=${area}`, label: `TBN ${name}교통방송 편성표` });
const tbnHome = (area, name) => ({ url: `https://www.tbn.or.kr/main.tbn?area_code=${area}`, label: `TBN ${name}교통방송 홈페이지` });

// ---------------------------------------------------------------------------
// TBN 교통방송: www.tbn.it.kr/{지역}/myStream/playlist.m3u8
// area: TBN 지역 코드(실시간 듣기 페이지의 area_code). 이름은 TBN 사이트 표기(광주 → 전남광주)
// ---------------------------------------------------------------------------
const TBN_STATIONS = [
  ['gyeongin', '경인', 'seoul', 6],
  ['busan', '부산', 'busan', 2],
  ['ulsan', '울산', 'busan', 9],
  ['gyeongnam', '경남', 'busan', 10],
  ['daegu', '대구', 'daegu', 4],
  ['kyungbuk', '경북', 'daegu', 11],
  ['gwangju', '전남광주', 'gwangju', 3],
  ['jeonbuk', '전북', 'jeonbuk', 8],
  ['daejeon', '대전', 'daejeon', 5],
  ['chungnam', '충남', 'daejeon', 14],
  ['chungbuk', '충북', 'chungbuk', 13],
  ['gangwon', '강원', 'gangwon', 7],
  ['jeju', '제주', 'jeju', 12],
].map(([path, name, region, area]) => ({
  id: `tbn-${path}`,
  name: `TBN ${name}교통방송`,
  desc: '교통정보 전문',
  group: G.TBN,
  regions: [region],
  source: `https://www.tbn.it.kr/${path}/myStream/playlist.m3u8`,
  home: tbnHome(area, name),
  timetable: tbnTimetable(area, name),
  meta: { provider: 'tbn', area },
}));

// ---------------------------------------------------------------------------
// 보도·지역·기타
// ---------------------------------------------------------------------------
// 국악방송은 세 채널이 한 편성표다(channel: main 전국 | gj 광주 | dj 대전).
const KUGAK_HOME = { url: 'https://www.igbf.kr/gugak_web/main/', label: '국악방송 홈페이지' };
const KUGAK_TIMETABLE = { url: 'https://www.igbf.kr/gugak_web/?sub_num=786', label: '국악방송 라디오 편성표' };
const TBS_HOME = { url: 'http://tbs.seoul.kr/fm/index.do', label: 'TBS 라디오 홈페이지' };
const gugak = (channel) => scheduleMeta('gugak', 'https://www.igbf.kr/gugak_web/?sub_num=786&otherDay={ymd}', { channel });

const OTHER_STATIONS = [
  {
    id: 'ytn', name: 'YTN 라디오', desc: '뉴스 전문', regions: ['seoul'],
    source: 'https://radiolive.ytn.co.kr/radio/_definst_/20211118_fmlive/playlist.m3u8',
    home: { url: 'https://radio.ytn.co.kr/', label: 'YTN 라디오 홈페이지' },
    timetable: { url: 'https://radio.ytn.co.kr/schedule/daily.php', label: 'YTN 라디오 편성표' },
    ...scheduleMeta('ytn', 'https://radio.ytn.co.kr/schedule/daily.php?ymd={ymd}'),
  },
  {
    id: 'tbs-fm', name: 'TBS FM', desc: '뉴스·시사·음악', regions: ['seoul'],
    source: 'https://cdnfm.tbs.seoul.kr/tbs/_definst_/tbs_fm_web_360.smil/playlist.m3u8',
    home: TBS_HOME,
    timetable: { url: 'http://tbs.seoul.kr/fm/schedule.do', label: 'TBS FM 편성표' },
    ...scheduleMeta('tbs', 'http://tbs.seoul.kr/fm/index.do'),
  },
  {
    id: 'obs', name: 'OBS 라디오', desc: '종합', regions: ['seoul'],
    source: 'https://vod3.obs.co.kr:444/live/obsstream1/radio.stream/playlist.m3u8',
    home: { url: 'https://www.obs.co.kr/radio/', label: 'OBS 라디오 홈페이지' },
    timetable: { url: 'https://www.obs.co.kr/schedule/?type=radio', label: 'OBS 라디오 편성표' },
    ...scheduleMeta('obs', 'https://www.obs.co.kr/schedule/?type=radio&year={y}&month={m}&day={d}'),
  },
  {
    id: 'ifm', name: 'iFM 경인방송', desc: '뉴스·시사·음악', regions: ['seoul'],
    source: 'https://stream.ifm.kr/live/aod1/playlist.m3u8',
    home: { url: 'https://www.ifm.kr/radio', label: '경인방송 라디오 홈페이지' },
    timetable: { url: 'https://www.ifm.kr/schedule', label: 'iFM 경인방송 편성표' },
    bora: 'https://stream.ifm.kr/live/bora1/playlist.m3u8',
    ...scheduleMeta('ifm', 'https://www.ifm.kr/schedule?date={date}'),
  },
  {
    id: 'kookbang', name: 'KFN 라디오', desc: '국군 방송', regions: ALL,
    source: 'https://mediaworks.dema.mil.kr/live_edge/audio.sdp/playlist.m3u8',
    home: { url: 'https://radio.dema.mil.kr/web/radio/main.do', label: '국방홍보원 라디오 홈페이지' },
    timetable: { url: 'https://radio.dema.mil.kr/web/radio/timetable.do', label: 'KFN 라디오 편성표' },
    ...scheduleMeta('kfn', 'https://radio.dema.mil.kr/web/api/v1/media/radio/fmTimeTableListAjax.do', { body: '{"program_date":"{ymd}"}' }),
  },
  {
    id: 'kugak', name: '국악방송', desc: '국악 전문', regions: ['seoul'],
    source: 'https://mgugaklive.nowcdn.co.kr/gugakradio/gugakradio.stream/playlist.m3u8', home: KUGAK_HOME,
    timetable: KUGAK_TIMETABLE,
    ...gugak('main'),
  },
  {
    id: 'kugak-gwangju', name: '광주국악방송', desc: '국악 전문', regions: ['gwangju'],
    source: 'https://mgugaklive.nowcdn.co.kr/gugakgwangju/Glive.stream/playlist.m3u8', home: KUGAK_HOME,
    timetable: KUGAK_TIMETABLE,
    ...gugak('gj'),
  },
  {
    id: 'kugak-daejeon', name: '대전국악방송', desc: '국악 전문', regions: ['daejeon'],
    source: 'https://mgugaklive.nowcdn.co.kr/gugakdaejeon/Daejeonradio.stream/playlist.m3u8', home: KUGAK_HOME,
    timetable: KUGAK_TIMETABLE,
    ...gugak('dj'),
  },
].map((s) => ({ ...s, group: G.NEWS }));

// ---------------------------------------------------------------------------
// 공동체라디오
// ---------------------------------------------------------------------------
const COMMUNITY_STATIONS = [
  // MP3. 공식 듣기 주소가 http인 곳(성남FM, 서대문FM, 수원FM, 단원FM)은 같은 방송의 https 주소를 쓴다(03 §2.10).
  { id: 'gwanakfm', name: '관악FM', desc: '관악공동체라디오', regions: ['seoul'], source: 'https://icecast.radios.kr/gwanakfm', home: { url: 'https://www.radiogfm.net/', label: '관악FM 홈페이지' }, timetable: { url: 'https://www.radiogfm.net/formation/', label: '관악FM 편성표' } },
  {
    id: 'mapofm', name: '마포FM', desc: '마포공동체라디오', regions: ['seoul'],
    source: 'https://stream.cradio.kr/mapofm', home: { url: 'https://mapofm.net/', label: '마포FM 홈페이지' },
    timetable: { url: 'https://mapofm.net/timetable', label: '마포FM 편성표' },
    ...scheduleMeta('cradio', 'https://cradio.kr/api/schedule/mapofm.json'),
  },
  { id: 'sdmfm', name: '서대문FM', desc: '서대문공동체라디오', regions: ['seoul'], source: 'https://icecast.radios.kr/sdmfm', home: { url: 'https://www.sdmradio.net/', label: '서대문FM 홈페이지' } },
  { id: 'seongnamfm', name: '성남FM', desc: '성남공동체라디오', regions: ['seoul'], source: 'https://stream.cradio.kr/seongnamfm', home: { url: 'http://www.fmnara.com/', label: '성남FM 홈페이지' } },
  { id: 'sonefm', name: '수원FM', desc: '수원공동체라디오', regions: ['seoul'], source: 'https://stream.cradio.kr/sonefm', home: { url: 'https://sonefm963.com/', label: '수원FM 홈페이지' }, timetable: { url: 'https://sonefm963.com/%ed%8e%b8%ec%84%b1%ec%a0%95%eb%b3%b4-%eb%93%a3%eb%9d%bc/', label: '수원FM 편성표' } },
  { id: 'dwfm', name: '단원FM', desc: '안산공동체미디어', regions: ['seoul'], source: 'https://stream.cradio.kr/dwfm1', home: { url: 'https://dwfm.communityradio.kr/', label: '안산공동체미디어 홈페이지' } },
  { id: 'gurifm', name: 'GO구리FM', desc: '구리공동체라디오', regions: ['seoul'], source: 'https://icecast.radios.kr/gurifm', home: { url: 'http://gogurifm.radios.kr/', label: 'GO구리FM 홈페이지' } },
  { id: 'sejongfm', name: '세종FM', desc: '세종공동체라디오', regions: ['daejeon'], source: 'https://stream.cradio.kr/sejongfm', home: { url: 'https://sfm.kr/', label: '세종FM 홈페이지' }, timetable: { url: 'https://sfm.kr/33', label: '세종FM 편성표' } },
  { id: 'okcheonfm', name: '옥천FM', desc: '옥천공동체라디오', regions: ['chungbuk'], source: 'https://stream.cradio.kr/obn' },
  { id: 'gbsfm', name: 'GBS고려방송', desc: '고려인마을 공동체라디오', regions: ['gwangju'], source: 'https://icecast.radios.kr/crfm', home: { url: 'https://gbsfm.co.kr/', label: '고려방송 홈페이지' }, timetable: { url: 'https://gbsfm.co.kr/b-1/', label: 'GBS고려방송 편성표' } },
  { id: 'suncheonfm', name: '순천FM', desc: '순천공동체라디오', regions: ['gwangju'], source: 'https://icecast.radios.kr/suncheonfm' },
  { id: 'jeonjufm', name: '전주FM', desc: '전주공동체라디오', regions: ['jeonbuk'], source: 'https://stream.cradio.kr/jcfm1', home: { url: 'https://jcfm.kr/', label: '전주FM 홈페이지' }, timetable: { url: 'https://jcfm.kr/untitled-7', label: '전주FM 편성표' } },
  { id: 'scnfm', name: 'SCN성서FM', desc: '성서공동체라디오', regions: ['daegu'], source: 'https://stream.cradio.kr/scnfm', home: { url: 'http://scnfm.or.kr/', label: '성서공동체FM 홈페이지' }, timetable: { url: 'http://scnfm.or.kr/%ed%8e%b8%ec%84%b1%ed%91%9c/', label: 'SCN성서FM 편성표' } },
  { id: 'daegudongfm', name: '대구동구FM', desc: '대구동구공동체라디오', regions: ['daegu'], source: 'https://stream.cradio.kr/daegufm', home: { url: 'https://www.youtube.com/channel/UCKnoxs0ESaYFRuK2i-FwO5Q', label: '대구동구FM 유튜브' } },
  { id: 'yeongjufm', name: '영주FM', desc: '영주공동체라디오', regions: ['daegu'], source: 'https://icecast.radios.kr/yeongjufm', home: { url: 'https://www.youtube.com/channel/UCDuq2Zp_KtCFAgWd9aGdCmA', label: '영주FM 유튜브' } },
  { id: 'sangjufm', name: '상주FM', desc: '상주공동체라디오', regions: ['daegu'], source: 'https://icecast.radios.kr/sangjufm' },
  { id: 'namhaefm', name: '남해FM', desc: '남해공동체라디오', regions: ['busan'], source: 'https://icecast.radios.kr/namhaefm', home: { url: 'https://namhaefm.com/', label: '남해FM 홈페이지' } },
  { id: 'yeonjefm', name: '연제FM', desc: '연제공동체라디오', regions: ['busan'], source: 'https://stream.cradio.kr/yeonjefm', home: { url: 'https://yeonjefm.kr/', label: '연제FM 홈페이지' }, timetable: { url: 'https://yeonjefm.kr/schedule/', label: '연제FM 편성표' } },
].map((s) => ({ ...s, group: G.COMMUNITY }));

// ---------------------------------------------------------------------------
// 외국어방송
// ---------------------------------------------------------------------------
const afn = (station) => ({ resolver: 'afn', station });

// Arirang 편성 API는 사이트의 중계 주소(proxy)로만 열린다(직접 부르면 403).
const ARIRANG_BODY =
  '{"address":"https://script.arirang.com/api/v1/bis/listScheduleV3.do","method":"POST","headers":{},"body":{"data":{"dmParam":{"chanId":"CH_R","broadYmd":"{ymd}","planNo":"1"}}}}';

const FOREIGN_STATIONS = [
  {
    id: 'tbs-efm', name: 'TBS eFM', desc: '영어 전문', regions: ['seoul'],
    source: 'https://cdnefm.tbs.seoul.kr/tbs/_definst_/tbs_efm_web_360.smil/playlist.m3u8',
    home: TBS_HOME,
    timetable: { url: 'http://tbs.seoul.kr/eFm/schedule.do', label: 'TBS eFM 편성표' },
    ...scheduleMeta('tbs', 'http://tbs.seoul.kr/eFm/index.do'),
  },
  {
    id: 'arirang', name: 'Arirang Radio', desc: '영어 · 한국 시사·문화', regions: ALL,
    source: 'https://amdlive-ch03-ctnd-com.akamaized.net/arirang_3ch/smil:arirang_3ch.smil/playlist.m3u8',
    home: { url: 'https://www.arirang.com/radio', label: 'Arirang 라디오 홈페이지' },
    timetable: { url: 'https://www.arirang.com/schedule?type=radio', label: 'Arirang Radio 편성표' },
    ...scheduleMeta('arirang', 'https://www.arirang.com/v1.0/open/external/proxy', { body: ARIRANG_BODY }),
  },
  {
    id: 'befm', name: '부산영어방송', desc: '영어 전문', regions: ['busan'],
    source: 'https://live.cdn.smilecdn.com/befm905_live/live/playlist.m3u8',
    home: { url: 'https://www.befm.or.kr/main.php?lang=ko', label: '부산영어방송 홈페이지' },
    timetable: { url: 'https://www.befm.or.kr/sub/template.php?midx=37&lang=ko', label: '부산영어방송 편성표' },
    ...scheduleMeta('befm', 'https://www.befm.or.kr/sub/template.php?midx=37&lang=ko'),
  },
  {
    id: 'ggn', name: '글로벌광주방송', desc: '영어 전문', regions: ['gwangju'],
    source: 'https://media.ggn.or.kr/live',
    home: { url: 'https://www.ggn.or.kr/program/list.do?menuNo=91', label: 'GGN 글로벌광주방송 라디오 홈페이지' },
    timetable: { url: 'https://www.ggn.or.kr/sub/content.do?cno=14&day=0&menuNo=94', label: '글로벌광주방송 편성표' },
    ...scheduleMeta('ggn', 'https://www.ggn.or.kr/sub/content.do?cno=14&menuNo=94&day={weekday}'),
  },
  { id: 'afn-humphreys', name: 'AFN FM Humphreys', desc: '주한미군 방송', regions: ['seoul'], source: afn('AFNP_OSN') },
  { id: 'afn-daegu', name: 'AFN FM Daegu', desc: '주한미군 방송', regions: ['daegu'], source: afn('AFNP_DGU') },
  { id: 'afn-kunsan', name: 'AFN FM Kunsan', desc: '주한미군 방송', regions: ['jeonbuk'], source: afn('AFNP_KSN') },
].map((s) => ({ ...s, group: G.FOREIGN }));

// ---------------------------------------------------------------------------
// 종교방송
// ---------------------------------------------------------------------------
// FEBC: 공식 플레이어(seoul.febc.net/radio/schedule/live/{지사 번호})의 주소. channel: 플레이어의 channelId(지사 번호와 다름)
const febc = (path, channel) => ({
  source: `https://mlive3.febc.net/${path}/playlist.m3u8`,
  desc: '개신교 방송',
  meta: { provider: 'febc', channel },
});
// WBS: area는 온에어 페이지(wbsi.kr/onair_radio.php?r=)의 지역 이름
const wbs = (source, area) => ({
  source,
  desc: '원불교 방송',
  home: { url: 'https://wbsi.kr/', label: '원음방송 홈페이지' },
  ...scheduleMeta('wbs', `https://wbsi.kr/onair_radio.php?r=${encodeURIComponent(area)}`),
});
// BBS: code는 BBS 온에어 페이지(bbs.or.kr/HOME2/?ACT=ONAIR&pType=RADIO&CODE=)의 지역 코드
const bbs = (source, code) => ({
  source,
  desc: '불교 방송',
  ...scheduleMeta('bbs', 'https://www.bbs.or.kr/HOME2/controls/', { body: `{"ACT":"SCHEDULE_CUR_NEW","CODE":"${code}","GUBUN":"RADIO"}` }),
});
// CPBC: area는 CPBC 라디오 앱의 지역 번호(01 서울, 03 대구, 04 광주, 05 부산)
const cpbc = (source, area) => ({
  source,
  desc: '천주교 방송',
  ...scheduleMeta('cpbc', `https://apis.cpbc.co.kr/radio-api/schedule/${area}/{ymd}`),
});

const BBS_HOME = { url: 'https://www.bbs.or.kr/HOME2/', label: 'BBS불교방송 홈페이지' };

const RELIGION_STATIONS = [
  // FEBC 극동방송
  { id: 'febc-seoul', name: 'FEBC 서울극동방송', regions: ['seoul'], ...febc('live5/seoulfm', 175), home: { url: 'https://seoul.febc.net/', label: '서울극동방송 홈페이지' }, timetable: { url: 'https://seoul.febc.net/radio/schedule', label: 'FEBC 서울극동방송 편성표' } },
  { id: 'febc-busan', name: 'FEBC 부산극동방송', regions: ['busan'], ...febc('live5/bsfebc', 1219), home: { url: 'https://busan.febc.net/', label: '부산극동방송 홈페이지' }, timetable: { url: 'https://busan.febc.net/radio/schedule', label: 'FEBC 부산극동방송 편성표' } },
  { id: 'febc-ulsan', name: 'FEBC 울산극동방송', regions: ['busan'], ...febc('live5/uslive', 1247), home: { url: 'https://ulsan.febc.net/', label: '울산극동방송 홈페이지' }, timetable: { url: 'https://ulsan.febc.net/radio/schedule', label: 'FEBC 울산극동방송 편성표' } },
  { id: 'febc-changwon', name: 'FEBC 창원극동방송', regions: ['busan'], ...febc('live5/cwlive', 1240), home: { url: 'https://changwon.febc.net/', label: '창원극동방송 홈페이지' }, timetable: { url: 'https://changwon.febc.net/radio/schedule', label: 'FEBC 창원극동방송 편성표' } },
  { id: 'febc-daegu', name: 'FEBC 대구극동방송', regions: ['daegu'], ...febc('live5/daegulive', 1251), home: { url: 'https://daegu.febc.net/', label: '대구극동방송 홈페이지' }, timetable: { url: 'https://daegu.febc.net/radio/schedule', label: 'FEBC 대구극동방송 편성표' } },
  { id: 'febc-pohang', name: 'FEBC 포항극동방송', regions: ['daegu'], ...febc('live5/phlive', 1244), home: { url: 'https://pohang.febc.net/', label: '포항극동방송 홈페이지' }, timetable: { url: 'https://pohang.febc.net/radio/schedule', label: 'FEBC 포항극동방송 편성표' } },
  { id: 'febc-gwangju', name: 'FEBC 광주극동방송', regions: ['gwangju'], ...febc('live5/gjlive', 1254), home: { url: 'https://gj.febc.net/', label: '광주극동방송 홈페이지' }, timetable: { url: 'https://gj.febc.net/radio/schedule', label: 'FEBC 광주극동방송 편성표' } },
  { id: 'febc-mokpo', name: 'FEBC 목포극동방송', regions: ['gwangju'], ...febc('live5/mplive', 1227), home: { url: 'https://mokpo.febc.net/', label: '목포극동방송 홈페이지' }, timetable: { url: 'https://mokpo.febc.net/radio/schedule', label: 'FEBC 목포극동방송 편성표' } },
  { id: 'febc-jeonnam', name: 'FEBC 전남동부극동방송', regions: ['gwangju'], ...febc('live/jndblive', 1257), home: { url: 'https://jndb.febc.net/', label: '전남동부극동방송 홈페이지' }, timetable: { url: 'https://jndb.febc.net/radio/schedule', label: 'FEBC 전남동부극동방송 편성표' } },
  { id: 'febc-jeonbuk', name: 'FEBC 전북극동방송', regions: ['jeonbuk'], ...febc('live5/jblive', 1260), home: { url: 'https://jb.febc.net/', label: '전북극동방송 홈페이지' }, timetable: { url: 'https://jb.febc.net/radio/schedule', label: 'FEBC 전북극동방송 편성표' } },
  { id: 'febc-daejeon', name: 'FEBC 대전극동방송', regions: ['daejeon'], ...febc('live5/djlive', 1216), home: { url: 'https://daejeon.febc.net/', label: '대전극동방송 홈페이지' }, timetable: { url: 'https://daejeon.febc.net/radio/schedule', label: 'FEBC 대전극동방송 편성표' } },
  { id: 'febc-gangwon', name: 'FEBC 강원극동방송', regions: ['gangwon'], ...febc('live5/ydlive', 1223), home: { url: 'https://gangwon.febc.net/', label: '강원극동방송 홈페이지' }, timetable: { url: 'https://gangwon.febc.net/radio/schedule', label: 'FEBC 강원극동방송 편성표' } },
  { id: 'febc-jeju', name: 'FEBC 제주극동방송', regions: ['jeju'], ...febc('live5/jejufm', 1236), home: { url: 'https://jeju.febc.net/', label: '제주극동방송 홈페이지' }, timetable: { url: 'https://jeju.febc.net/radio/schedule', label: 'FEBC 제주극동방송 편성표' } },
  // BBS 불교방송
  { id: 'bbs-seoul', name: 'BBS 서울불교방송', regions: ['seoul'], ...bbs('https://bbslive.clouducs.com/bbsradio-mlive/radio.stream/playlist.m3u8', 'WWW'), home: BBS_HOME, timetable: { url: 'https://www.bbs.or.kr/HOME2/?ACT=SCHEDULE&SchGubun=RADIO', label: 'BBS 서울불교방송 편성표' } },
  { id: 'bbs-busan', name: 'BBS 부산불교방송', regions: ['busan'], ...bbs('http://live.cdn.smilecdn.com:1935/bbsfm_live/live.sdp/playlist.m3u8', 'BUSAN'), home: { url: 'https://www.busanbbs.co.kr/', label: '부산불교방송 홈페이지' }, timetable: { url: 'https://www.busanbbs.co.kr/sub02/sub02_07.php', label: 'BBS 부산불교방송 편성표' } },
  { id: 'bbs-daegu', name: 'BBS 대구불교방송', regions: ['daegu'], ...bbs('http://live.cdn.smilecdn.com:1935/dgbbs_live/live/playlist.m3u8', 'DAEGU'), home: { url: 'https://www.dgbbs.co.kr/', label: '대구불교방송 홈페이지' }, timetable: { url: 'https://www.dgbbs.co.kr/01_onair/?mcode=0401030000', label: 'BBS 대구불교방송 편성표' } },
  { id: 'bbs-gwangju', name: 'BBS 광주불교방송', regions: ['gwangju'], ...bbs('http://live.cdn.smilecdn.com:1935/kjbbs1_live/live/playlist.m3u8', 'KWANGJU'), home: { url: 'https://kjbbs.co.kr/', label: '광주불교방송 홈페이지' }, timetable: { url: 'https://kjbbs.co.kr/sub02/bbs_pairing.php', label: 'BBS 광주불교방송 편성표' } },
  { id: 'bbs-jeju', name: 'BBS 제주불교방송', regions: ['jeju'], ...bbs('http://kdbmobile.clouducs.com:1935/jeju/jeju.stream_aac/playlist.m3u8', 'JEJU'), home: BBS_HOME, timetable: { url: 'http://www.jejubbs.co.kr/sub02/sub02_07.php', label: 'BBS 제주불교방송 편성표' } },
  // CPBC 가톨릭평화방송
  { id: 'cpbc-seoul', name: 'CPBC 가톨릭평화방송', regions: ['seoul'], ...cpbc('http://onair1.cpbc.co.kr:1935/live/_definst_/Instreamer.stream_aac/playlist.m3u8', '01'), home: { url: 'https://www.cpbc.co.kr/', label: 'cpbc플러스 홈페이지' }, timetable: { url: 'https://www.cpbc.co.kr/schedule.html?channel=radio', label: 'CPBC 가톨릭평화방송 편성표' } },
  { id: 'cpbc-busan', name: 'CPBC 부산가톨릭평화방송', regions: ['busan'], ...cpbc('http://pbcradio.dynamicsmart.com:1935/radio/bscpbc-radio/index.m3u8', '05'), home: { url: 'http://web.pbcbs.co.kr/', label: '부산가톨릭평화방송 홈페이지' }, timetable: { url: 'http://web.pbcbs.co.kr/Company/content9.asp?MENUDIV=7', label: 'CPBC 부산가톨릭평화방송 편성표' } },
  { id: 'cpbc-daegu', name: 'CPBC 대구가톨릭평화방송', regions: ['daegu'], ...cpbc('http://live.dgcpbc.co.kr/dgcpbclive/livestream/playlist.m3u8', '03'), home: { url: 'https://www.dgcpbc.co.kr/', label: '대구가톨릭평화방송 홈페이지' }, timetable: { url: 'https://www.dgcpbc.co.kr/w_schedule01.htm', label: 'CPBC 대구가톨릭평화방송 편성표' } },
  { id: 'cpbc-gwangju', name: 'CPBC 광주가톨릭평화방송', regions: ['gwangju'], ...cpbc('http://pbcradio.dynamicsmart.com:1935/radio/kjpbc2/index.m3u8', '04'), home: { url: 'https://kjpbc.com/', label: '광주가톨릭평화방송 홈페이지' }, timetable: { url: 'https://kjpbc.com/sub.php?PID=0201', label: 'CPBC 광주가톨릭평화방송 편성표' } },
  // WBS 원음방송 (Icecast MP3)
  { id: 'wbs-seoul', name: 'WBS 서울원음방송', regions: ['seoul'], ...wbs('https://wbsradio.kr/wbs-seoul', '서울'), timetable: { url: 'https://wbsi.kr/schedule_radio.php?r=%EC%84%9C%EC%9A%B8', label: 'WBS 서울원음방송 편성표' } },
  { id: 'wbs-busan', name: 'WBS 부산원음방송', regions: ['busan'], ...wbs('https://wbsradio2.kr/wbs-b', '부산'), timetable: { url: 'https://wbsi.kr/schedule_radio.php?r=%EB%B6%80%EC%82%B0', label: 'WBS 부산원음방송 편성표' } },
  { id: 'wbs-daegu', name: 'WBS 대구원음방송', regions: ['daegu'], ...wbs('https://wbsradio2.kr/wbs-d', '대구'), timetable: { url: 'https://wbsi.kr/schedule_radio.php?r=%EB%8C%80%EA%B5%AC', label: 'WBS 대구원음방송 편성표' } },
  { id: 'wbs-gwangju', name: 'WBS 광주원음방송', regions: ['gwangju'], ...wbs('https://wbsradio2.kr/wbs-g', '광주'), timetable: { url: 'https://wbsi.kr/schedule_radio.php?r=%EA%B4%91%EC%A3%BC', label: 'WBS 광주원음방송 편성표' } },
  { id: 'wbs-jeonbuk', name: 'WBS 전북원음방송', regions: ['jeonbuk'], ...wbs('https://wbsradio2.kr/wbs-j', '전북'), timetable: { url: 'https://wbsi.kr/schedule_radio.php?r=%EC%A0%84%EB%B6%81', label: 'WBS 전북원음방송 편성표' } },
].map((s) => ({ ...s, group: G.RELIGION }));

export const STATIONS = withFreq([
  ...kbsStations(),
  ...mbcStations(),
  ...SBS_STATIONS,
  ...EBS_STATIONS,
  ...CBS_STATIONS,
  ...TBN_STATIONS,
  ...OTHER_STATIONS,
  ...COMMUNITY_STATIONS,
  ...RELIGION_STATIONS,
  ...FOREIGN_STATIONS,
]);

const byId = new Map(STATIONS.map((s) => [s.id, s]));
if (byId.size !== STATIONS.length) {
  throw new Error('stations.js: 중복된 채널 id가 있습니다.');
}
const unknownFreq = Object.keys(FREQ).filter((id) => !byId.has(id));
if (unknownFreq.length) throw new Error(`freq.js: 없는 채널 id ${unknownFreq.join(', ')}`);

// 'FM 101.5 제주' → { band: 'FM', value: '101.5', area: '제주' }. 형식이 틀리면 시작할 때 멈춘다.
function parseFreq(text) {
  const m = /^(FM|AM) (\d+(?:\.\d)?) (\S.*)$/.exec(text);
  if (!m) throw new Error(`freq.js: 주파수 형식 오류 '${text}'`);
  return { band: m[1], value: m[2], area: m[3] };
}

// 배열은 그대로(FM은 채널 권역 안의 지역만), 전국 채널의 권역별 객체는 항목마다 region을 붙여 편다. AM은 FM이 없는 채널만 둔다(04 ADR-25).
function withFreq(stations) {
  const regionIds = new Set(REGIONS.map((r) => r.id));
  return stations.map((s) => {
    const data = FREQ[s.id];
    if (!data) return s;
    let freq;
    if (Array.isArray(data)) {
      freq = data.map(parseFreq);
      if (!s.regions.includes('*')) {
        for (const f of freq.filter((f) => f.band === 'FM')) {
          const region = AREA_REGION.get(f.area);
          if (!region) throw new Error(`freq.js: AREA_REGION에 없는 지역 '${f.area}' (${s.id})`);
          if (!s.regions.includes(region)) throw new Error(`freq.js: 권역 밖 주파수 '${f.area}' (${s.id})`);
        }
      }
    } else {
      if (!s.regions.includes('*')) throw new Error(`freq.js: 권역별 주파수는 전국 채널만 '${s.id}'`);
      freq = Object.entries(data).flatMap(([region, list]) => {
        if (!regionIds.has(region)) throw new Error(`freq.js: 없는 권역 '${region}' (${s.id})`);
        return list.map((text) => ({ ...parseFreq(text), region }));
      });
    }
    if (freq.some((f) => f.band === 'AM') && freq.some((f) => f.band === 'FM')) throw new Error(`freq.js: FM이 있는 채널에 AM '${s.id}'`);
    return { ...s, freq };
  });
}

export function findStation(id) {
  return byId.get(id) ?? null;
}
