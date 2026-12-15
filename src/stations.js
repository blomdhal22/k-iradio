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

const KBS_LOCALS = [
  { city: 'busan', name: 'KBS부산', region: 'busan', prefix: '10', channels: ['1radio', '2radio', '1fm'] },
  { city: 'ulsan', name: 'KBS울산', region: 'busan', prefix: '11', channels: ['1radio'] },
  { city: 'changwon', name: 'KBS창원', region: 'busan', prefix: '20', channels: ['1radio', '2radio', '1fm'] },
  { city: 'jinju', name: 'KBS진주', region: 'busan', prefix: '21', channels: ['1radio'] },
  { city: 'daegu', name: 'KBS대구', region: 'daegu', prefix: '30', channels: ['1radio', '2radio', '1fm'] },
  { city: 'andong', name: 'KBS안동', region: 'daegu', prefix: '31', channels: ['1radio'] },
  { city: 'pohang', name: 'KBS포항', region: 'daegu', prefix: '32', channels: ['1radio'] },
  { city: 'gwangju', name: 'KBS광주', region: 'gwangju', prefix: '40', channels: ['1radio', '2radio', '1fm'] },
  { city: 'mokpo', name: 'KBS목포', region: 'gwangju', prefix: '41', channels: ['1radio', '1fm'] },
  { city: 'suncheon', name: 'KBS순천', region: 'gwangju', prefix: '43', channels: ['1radio'] },
  { city: 'jeonju', name: 'KBS전주', region: 'jeonbuk', prefix: '50', channels: ['1radio', '2radio', '1fm'] },
  { city: 'daejeon', name: 'KBS대전', region: 'daejeon', prefix: '60', channels: ['1radio', '2radio', '1fm'] },
  { city: 'cheongju', name: 'KBS청주', region: 'chungbuk', prefix: '70', channels: ['1radio', '2radio', '1fm'] },
  { city: 'chungju', name: 'KBS충주', region: 'chungbuk', prefix: '71', channels: ['1radio', '1fm'] },
  { city: 'chuncheon', name: 'KBS춘천', region: 'gangwon', prefix: '80', channels: ['1radio', '2radio', '1fm'] },
  { city: 'gangneung', name: 'KBS강릉', region: 'gangwon', prefix: '81', channels: ['1radio', '1fm'] },
  { city: 'wonju', name: 'KBS원주', region: 'gangwon', prefix: '82', channels: ['1radio', '1fm'] },
  { city: 'jeju', name: 'KBS제주', region: 'jeju', prefix: '90', channels: ['1radio', '2radio', '1fm'] },
];

function kbsStations() {
  const list = Object.entries(KBS_CHANNELS).map(([key, ch]) => ({
    id: `kbs-${key}`,
    name: `KBS ${ch.name}`,
    desc: ch.desc,
    group: G.KBS,
    regions: ['seoul'],
    source: { resolver: 'kbs', code: ch.code },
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
  },
  {
    city: 'ulsan', name: '울산MBC', region: 'busan',
    sfm: 'https://5ddfd163bd00d.streamlock.net/STDFM/STDFM/playlist.m3u8',
    fm4u: 'https://5ddfd163bd00d.streamlock.net/FM4U/FM4U/playlist.m3u8',
  },
  {
    city: 'changwon', name: 'MBC경남', region: 'busan',
    sfm: 'https://wowza.mbcgn.kr/MBCFM/TV2.stream/playlist.m3u8',
    fm4u: 'https://wowza.mbcgn.kr/MBCFM4U/TV3.stream/playlist.m3u8',
  },
  {
    city: 'daegu', name: '대구MBC', region: 'daegu',
    sfm: 'https://5ee1ec6f32118.streamlock.net/amradio/am/playlist.m3u8',
    fm4u: 'https://5ee1ec6f32118.streamlock.net/fmradio/fm/playlist.m3u8',
  },
  {
    city: 'andong', name: '안동MBC', region: 'daegu',
    sfm: 'https://live.andongmbc.co.kr/live/amlive/playlist.m3u8',
    fm4u: 'https://live.andongmbc.co.kr/live/fmlive/playlist.m3u8',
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
  },
  {
    city: 'jeonju', name: '전주MBC', region: 'jeonbuk',
    sfm: 'https://live.jmbc.co.kr/live/am_live.m3u8',
    fm4u: 'https://live.jmbc.co.kr/live/fm_live.m3u8',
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
  },
  {
    city: 'cheongju', name: 'MBC충북', region: 'chungbuk',
    sfm: 'https://mbccbp.coreit.co.kr/radio_stfm/myStream.sdp/playlist.m3u8',
    fm4u: 'https://mbccbp.coreit.co.kr/radio_fm/myStream.sdp/playlist.m3u8',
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
  },
  {
    city: 'wonju', name: '원주MBC', region: 'gangwon',
    sfm: 'http://live.wjmbc.co.kr:1935/fm2/fm2/playlist.m3u8',
    fm4u: 'http://live.wjmbc.co.kr:1935/fm989/fm989/playlist.m3u8',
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
  },
];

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
      meta: { provider: 'mbc', channel: 'STFM' },
    },
    {
      id: 'mbc-fm4u', name: 'MBC FM4U', desc: MBC_DESC.fm4u, group: G.MBC, regions: ['seoul'],
      source: { resolver: 'mbc', channel: 'mfm' }, bora: { resolver: 'mbcBora', channel: 'mfm' },
      meta: { provider: 'mbc', channel: 'FM4U' },
    },
    {
      id: 'mbc-chm', name: 'MBC 올댓뮤직', desc: MBC_DESC.chm, group: G.MBC, regions: ['seoul'],
      source: { resolver: 'mbc', channel: 'chm' }, meta: { provider: 'mbc', channel: 'CHAM' },
    },
    {
      // 표준FM·FM4U 중 지금 영상이 나가는 쪽을 보여 준다.
      id: 'mbc-bora', name: 'MBC 보이는 라디오', desc: MBC_DESC.bora, group: G.MBC, regions: ['seoul'],
      source: { resolver: 'mbcBora' }, video: true, meta: { provider: 'mbcBora' },
    },
  ];
  for (const local of MBC_LOCALS) {
    list.push(
      {
        id: `mbc-sfm-${local.city}`, name: `${local.name} 표준FM`, desc: MBC_DESC.sfm,
        group: G.MBC, regions: [local.region], source: local.sfm, ...localMeta(local, 'sfm'),
      },
      {
        id: `mbc-fm4u-${local.city}`, name: `${local.name} FM4U`, desc: MBC_DESC.fm4u,
        group: G.MBC, regions: [local.region], source: local.fm4u, ...localMeta(local, 'fm4u'),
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

const SBS_STATIONS = [
  {
    id: 'sbs-powerfm', name: 'SBS 파워FM', desc: SBS_DESC.powerfm, regions: ['seoul'],
    source: sbsApi('powerpc/powerfm'), bora: sbsApi('visualpower/visualpower4'),
    meta: { provider: 'sbs', channel: 'S07' },
  },
  {
    id: 'sbs-lovefm', name: 'SBS 러브FM', desc: SBS_DESC.lovefm, regions: ['seoul'],
    source: sbsApi('lovepc/lovefm'), bora: sbsApi('visuallove/visuallove4'),
    meta: { provider: 'sbs', channel: 'S08' },
  },
  {
    id: 'sbs-gorealra', name: 'SBS 고릴라M', desc: SBS_DESC.gorealra, regions: ['seoul'],
    source: sbsApi('sbsdmbpc/sbsdmb'), meta: { provider: 'sbs', channel: 'S19' },
  },
  {
    id: 'knn-powerfm', name: 'KNN 파워FM', desc: SBS_DESC.powerNet, regions: ['busan'],
    source: 'https://stream1.knn.co.kr/hls/lb9ezl87d37uu0vy65bb_pfm/index.m3u8',
    ...scheduleMeta('bis', bisKnn('00002')),
  },
  {
    id: 'knn-lovefm', name: 'KNN 러브FM', desc: SBS_DESC.loveNet, regions: ['busan'],
    source: 'https://stream1.knn.co.kr/hls/b3y26uu6471k8tes9w7h_lfm/index.m3u8',
    ...scheduleMeta('bis', bisKnn('00004')),
  },
  {
    id: 'ubc-greenfm', name: 'UBC 그린FM', desc: SBS_DESC.powerNet, regions: ['busan'],
    source: 'https://stream.ubc.co.kr/hls/ubcfmstream/index.m3u8',
    ...scheduleMeta('ubc', 'https://www.ubc.co.kr/api/broadcast/schedule/?type=RADIO&date={ymd}'),
  },
  {
    id: 'tbc-dreamfm', name: 'TBC 드림FM', desc: SBS_DESC.powerNet, regions: ['daegu'],
    source: 'http://203.251.91.122:1935/on-air-Backup/fm/playlist.m3u8',
    ...scheduleMeta('tbc', 'https://www.tbc.co.kr/schedule/?mid=7_181&sYear={y}&sMonth={m}&sDate={d}'),
  },
  {
    id: 'kbc-myfm', name: 'KBC 마이FM', desc: SBS_DESC.powerNet, regions: ['gwangju'],
    source: 'https://vod.ikbc.co.kr/KBCFM/kbcra_aac/playlist.m3u8',
    ...scheduleMeta('kbc', 'https://www.ikbc.co.kr/schedule/fm?date={ymd}'),
  },
  {
    id: 'jtv-magicfm', name: 'JTV 매직FM', desc: SBS_DESC.powerNet, regions: ['jeonbuk'],
    source: 'http://61.85.197.53:1935/jtv_radio/myStream/playlist.m3u8',
  },
  {
    id: 'tjb-powerfm', name: 'TJB 파워FM', desc: SBS_DESC.powerNet, regions: ['daejeon'],
    source: 'https://vod.tjb.co.kr/radiolive/_definst_/radio_64k/playlist.m3u8',
    ...scheduleMeta('tjb', 'https://www.tjb.co.kr/sub0502'),
  },
  {
    id: 'cjb-joyfm', name: 'CJB 조이FM', desc: SBS_DESC.powerNet, regions: ['chungbuk'],
    source: 'https://wowza1.cjb.co.kr/live/cjbradio/playlist.m3u8',
    ...scheduleMeta('cjb', 'https://www.cjb.co.kr/base/php/onair_ajax.php?mod=radio&moveDate={date}'),
  },
  {
    id: 'g1-freshfm', name: 'G1 프레쉬FM', desc: SBS_DESC.powerNet, regions: ['gangwon'],
    source: 'http://61.82.49.4:1935/fm/_definst_/myStream/playlist.m3u8',
  },
  {
    id: 'jibs-newpowerfm', name: 'JIBS 뉴파워FM', desc: SBS_DESC.powerNet, regions: ['jeju'],
    source: 'http://123.140.197.22/stream/2/play.m3u8',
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

const EBS_STATIONS = [
  {
    id: 'ebs-fm', name: 'EBS FM', desc: '어학·교육·교양', regions: ALL,
    source: ebsFm, bora: ebsFm, ...scheduleMeta('ebs', ebsSchedule('RADIO')),
  },
  {
    id: 'ebs-bandi', name: 'EBS 반디', desc: '외국어 전문', regions: ALL,
    source: 'https://ebsonair.ebs.co.kr/cloud1/iradio/playlist.m3u8', ...scheduleMeta('ebs', ebsSchedule('IRADIO')),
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

const CBS_STATIONS = [
  {
    id: 'cbs-sfm', name: 'CBS 표준FM', regions: ['seoul'],
    source: cbsUrl('mweb_cbs981', 'cbs981'),
    bora: { resolver: 'cbsBora', channel: 'fm' },
    meta: { provider: 'cbs', channel: 'fm' },
  },
  {
    id: 'cbs-mfm', name: 'CBS 음악FM', regions: ['seoul'],
    source: cbsUrl('mweb_cbs939', 'cbs939'), meta: { provider: 'cbs', channel: 'musicfm' },
  },
  {
    id: 'cbs-joy4u', name: 'CBS JOY4U', regions: ALL,
    source: cbsUrl('mweb_cbscmc', 'cbscmc'), meta: { provider: 'cbs', channel: 'joy4u' },
  },
  // 부산은 서울과 번호가 반대다(busan939 = 표준FM). 부산CBS 플레이어와 같다.
  { id: 'cbs-sfm-busan', name: '부산CBS 표준FM', regions: ['busan'], source: cbsUrl('busan939'), ...cbsLocal(2) },
  { id: 'cbs-mfm-busan', name: '부산CBS 음악FM', regions: ['busan'], source: cbsUrl('busan981'), ...cbsLocal(2, 0) },
  { id: 'cbs-sfm-ulsan', name: '울산CBS 표준FM', regions: ['busan'], source: cbsUrl('ulsan'), ...cbsLocal(13) },
  { id: 'cbs-sfm-gyeongnam', name: '경남CBS 표준FM', regions: ['busan'], source: cbsUrl('gyeongnam'), ...cbsLocal(9) },
  { id: 'cbs-sfm-daegu', name: '대구CBS 표준FM', regions: ['daegu'], source: cbsUrl('daegu'), ...cbsLocal(1) },
  { id: 'cbs-mfm-daegu', name: '대구CBS 음악FM', regions: ['daegu'], source: cbsUrl('daegu939'), ...cbsLocal(1, 0) },
  { id: 'cbs-sfm-pohang', name: '포항CBS 표준FM', regions: ['daegu'], source: cbsUrl('pohang'), ...cbsLocal(8) },
  { id: 'cbs-sfm-gwangju', name: '광주CBS 표준FM', regions: ['gwangju'], source: cbsUrl('gwangju'), ...cbsLocal(3) },
  { id: 'cbs-mfm-gwangju', name: '광주CBS 음악FM', regions: ['gwangju'], source: cbsUrl('gwangju939'), ...cbsLocal(3, 0) },
  { id: 'cbs-sfm-jeonnam', name: '전남CBS 표준FM', regions: ['gwangju'], source: cbsUrl('jeonnam'), ...cbsLocal(12) },
  { id: 'cbs-sfm-jeonbuk', name: '전북CBS 표준FM', regions: ['jeonbuk'], source: cbsUrl('jeonbuk'), ...cbsLocal(4) },
  { id: 'cbs-sfm-daejeon', name: '대전CBS 표준FM', regions: ['daejeon'], source: cbsUrl('daejeon'), ...cbsLocal(7) },
  { id: 'cbs-sfm-cheongju', name: '충북CBS 표준FM', regions: ['chungbuk'], source: cbsUrl('cheongju'), ...cbsLocal(5) },
  { id: 'cbs-sfm-chuncheon', name: '강원CBS 표준FM', regions: ['gangwon'], source: cbsUrl('chuncheon'), ...cbsLocal(6) },
  { id: 'cbs-sfm-youngdong', name: '강원영동CBS 표준FM', regions: ['gangwon'], source: cbsUrl('youngdong'), ...cbsLocal(11) },
  { id: 'cbs-sfm-jeju', name: '제주CBS 표준FM', regions: ['jeju'], source: cbsUrl('jeju'), ...cbsLocal(10) },
].map((s) => ({ ...s, desc: CBS_DESC[s.id.split('-')[1]], group: G.CBS })); // id: cbs-{sfm|mfm|joy4u}[-지역]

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
  meta: { provider: 'tbn', area },
}));

// ---------------------------------------------------------------------------
// 보도·지역·기타
// ---------------------------------------------------------------------------
// 국악방송은 세 채널이 한 편성표다(channel: main 전국 | gj 광주 | dj 대전).
const gugak = (channel) => scheduleMeta('gugak', 'https://www.igbf.kr/gugak_web/?sub_num=786&otherDay={ymd}', { channel });

const OTHER_STATIONS = [
  {
    id: 'ytn', name: 'YTN 라디오', desc: '뉴스 전문', regions: ['seoul'],
    source: 'https://radiolive.ytn.co.kr/radio/_definst_/20211118_fmlive/playlist.m3u8',
    ...scheduleMeta('ytn', 'https://radio.ytn.co.kr/schedule/daily.php?ymd={ymd}'),
  },
  {
    id: 'tbs-fm', name: 'TBS FM', desc: '뉴스·시사·음악', regions: ['seoul'],
    source: 'https://cdnfm.tbs.seoul.kr/tbs/_definst_/tbs_fm_web_360.smil/playlist.m3u8',
    ...scheduleMeta('tbs', 'http://tbs.seoul.kr/fm/index.do'),
  },
  {
    id: 'obs', name: 'OBS 라디오', desc: '종합', regions: ['seoul'],
    source: 'https://vod3.obs.co.kr:444/live/obsstream1/radio.stream/playlist.m3u8',
    ...scheduleMeta('obs', 'https://www.obs.co.kr/schedule/?type=radio&year={y}&month={m}&day={d}'),
  },
  {
    id: 'ifm', name: 'iFM 경인방송', desc: '뉴스·시사·음악', regions: ['seoul'],
    source: 'https://stream.ifm.kr/live/aod1/playlist.m3u8',
    bora: 'https://stream.ifm.kr/live/bora1/playlist.m3u8',
    ...scheduleMeta('ifm', 'https://www.ifm.kr/schedule?date={date}'),
  },
  {
    id: 'kookbang', name: 'KFN 라디오', desc: '국군 방송', regions: ALL,
    source: 'https://mediaworks.dema.mil.kr/live_edge/audio.sdp/playlist.m3u8',
    ...scheduleMeta('kfn', 'https://radio.dema.mil.kr/web/api/v1/media/radio/fmTimeTableListAjax.do', { body: '{"program_date":"{ymd}"}' }),
  },
  {
    id: 'kugak', name: '국악방송', desc: '국악 전문', regions: ['seoul'],
    source: 'https://mgugaklive.nowcdn.co.kr/gugakradio/gugakradio.stream/playlist.m3u8', ...gugak('main'),
  },
  {
    id: 'kugak-gwangju', name: '광주국악방송', desc: '국악 전문', regions: ['gwangju'],
    source: 'https://mgugaklive.nowcdn.co.kr/gugakgwangju/Glive.stream/playlist.m3u8', ...gugak('gj'),
  },
  {
    id: 'kugak-daejeon', name: '대전국악방송', desc: '국악 전문', regions: ['daejeon'],
    source: 'https://mgugaklive.nowcdn.co.kr/gugakdaejeon/Daejeonradio.stream/playlist.m3u8', ...gugak('dj'),
  },
].map((s) => ({ ...s, group: G.NEWS }));

// ---------------------------------------------------------------------------
// 공동체라디오
// ---------------------------------------------------------------------------
const COMMUNITY_STATIONS = [
  // MP3. 공식 듣기 주소가 http인 곳(성남FM, 서대문FM, 수원FM, 단원FM)은 같은 방송의 https 주소를 쓴다(03 §2.10).
  { id: 'gwanakfm', name: '관악FM', desc: '관악공동체라디오', regions: ['seoul'], source: 'https://icecast.radios.kr/gwanakfm' },
  {
    id: 'mapofm', name: '마포FM', desc: '마포공동체라디오', regions: ['seoul'],
    source: 'https://stream.cradio.kr/mapofm',
    ...scheduleMeta('cradio', 'https://cradio.kr/api/schedule/mapofm.json'),
  },
  { id: 'sdmfm', name: '서대문FM', desc: '서대문공동체라디오', regions: ['seoul'], source: 'https://icecast.radios.kr/sdmfm' },
  { id: 'seongnamfm', name: '성남FM', desc: '성남공동체라디오', regions: ['seoul'], source: 'https://stream.cradio.kr/seongnamfm' },
  { id: 'sonefm', name: '수원FM', desc: '수원공동체라디오', regions: ['seoul'], source: 'https://stream.cradio.kr/sonefm' },
  { id: 'dwfm', name: '단원FM', desc: '안산공동체미디어', regions: ['seoul'], source: 'https://stream.cradio.kr/dwfm1' },
  { id: 'gurifm', name: 'GO구리FM', desc: '구리공동체라디오', regions: ['seoul'], source: 'https://icecast.radios.kr/gurifm' },
  { id: 'sejongfm', name: '세종FM', desc: '세종공동체라디오', regions: ['daejeon'], source: 'https://stream.cradio.kr/sejongfm' },
  { id: 'okcheonfm', name: '옥천FM', desc: '옥천공동체라디오', regions: ['chungbuk'], source: 'https://stream.cradio.kr/obn' },
  { id: 'gbsfm', name: 'GBS고려방송', desc: '고려인마을 공동체라디오', regions: ['gwangju'], source: 'https://icecast.radios.kr/crfm' },
  { id: 'suncheonfm', name: '순천FM', desc: '순천공동체라디오', regions: ['gwangju'], source: 'https://icecast.radios.kr/suncheonfm' },
  { id: 'jeonjufm', name: '전주FM', desc: '전주공동체라디오', regions: ['jeonbuk'], source: 'https://stream.cradio.kr/jcfm1' },
  { id: 'scnfm', name: 'SCN성서FM', desc: '성서공동체라디오', regions: ['daegu'], source: 'https://stream.cradio.kr/scnfm' },
  { id: 'daegudongfm', name: '대구동구FM', desc: '대구동구공동체라디오', regions: ['daegu'], source: 'https://stream.cradio.kr/daegufm' },
  { id: 'yeongjufm', name: '영주FM', desc: '영주공동체라디오', regions: ['daegu'], source: 'https://icecast.radios.kr/yeongjufm' },
  { id: 'sangjufm', name: '상주FM', desc: '상주공동체라디오', regions: ['daegu'], source: 'https://icecast.radios.kr/sangjufm' },
  { id: 'namhaefm', name: '남해FM', desc: '남해공동체라디오', regions: ['busan'], source: 'https://icecast.radios.kr/namhaefm' },
  { id: 'yeonjefm', name: '연제FM', desc: '연제공동체라디오', regions: ['busan'], source: 'https://stream.cradio.kr/yeonjefm' },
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
    ...scheduleMeta('tbs', 'http://tbs.seoul.kr/eFm/index.do'),
  },
  {
    id: 'arirang', name: 'Arirang Radio', desc: '영어 · 한국 시사·문화', regions: ALL,
    source: 'https://amdlive-ch03-ctnd-com.akamaized.net/arirang_3ch/smil:arirang_3ch.smil/playlist.m3u8',
    ...scheduleMeta('arirang', 'https://www.arirang.com/v1.0/open/external/proxy', { body: ARIRANG_BODY }),
  },
  {
    id: 'befm', name: '부산영어방송', desc: '영어 전문', regions: ['busan'],
    source: 'https://live.cdn.smilecdn.com/befm905_live/live/playlist.m3u8',
    ...scheduleMeta('befm', 'https://www.befm.or.kr/sub/template.php?midx=37&lang=ko'),
  },
  {
    id: 'ggn', name: '글로벌광주방송', desc: '영어 전문', regions: ['gwangju'],
    source: 'https://media.ggn.or.kr/live',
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

const RELIGION_STATIONS = [
  // FEBC 극동방송
  { id: 'febc-seoul', name: 'FEBC 서울극동방송', regions: ['seoul'], ...febc('live5/seoulfm', 175) },
  { id: 'febc-busan', name: 'FEBC 부산극동방송', regions: ['busan'], ...febc('live5/bsfebc', 1219) },
  { id: 'febc-ulsan', name: 'FEBC 울산극동방송', regions: ['busan'], ...febc('live5/uslive', 1247) },
  { id: 'febc-changwon', name: 'FEBC 창원극동방송', regions: ['busan'], ...febc('live5/cwlive', 1240) },
  { id: 'febc-daegu', name: 'FEBC 대구극동방송', regions: ['daegu'], ...febc('live5/daegulive', 1251) },
  { id: 'febc-pohang', name: 'FEBC 포항극동방송', regions: ['daegu'], ...febc('live5/phlive', 1244) },
  { id: 'febc-gwangju', name: 'FEBC 광주극동방송', regions: ['gwangju'], ...febc('live5/gjlive', 1254) },
  { id: 'febc-mokpo', name: 'FEBC 목포극동방송', regions: ['gwangju'], ...febc('live5/mplive', 1227) },
  { id: 'febc-jeonnam', name: 'FEBC 전남동부극동방송', regions: ['gwangju'], ...febc('live/jndblive', 1257) },
  { id: 'febc-jeonbuk', name: 'FEBC 전북극동방송', regions: ['jeonbuk'], ...febc('live5/jblive', 1260) },
  { id: 'febc-daejeon', name: 'FEBC 대전극동방송', regions: ['daejeon'], ...febc('live5/djlive', 1216) },
  { id: 'febc-gangwon', name: 'FEBC 강원극동방송', regions: ['gangwon'], ...febc('live5/ydlive', 1223) },
  { id: 'febc-jeju', name: 'FEBC 제주극동방송', regions: ['jeju'], ...febc('live5/jejufm', 1236) },
  // BBS 불교방송
  { id: 'bbs-seoul', name: 'BBS 서울불교방송', regions: ['seoul'], ...bbs('https://bbslive.clouducs.com/bbsradio-mlive/radio.stream/playlist.m3u8', 'WWW') },
  { id: 'bbs-busan', name: 'BBS 부산불교방송', regions: ['busan'], ...bbs('http://live.cdn.smilecdn.com:1935/bbsfm_live/live.sdp/playlist.m3u8', 'BUSAN') },
  { id: 'bbs-daegu', name: 'BBS 대구불교방송', regions: ['daegu'], ...bbs('http://live.cdn.smilecdn.com:1935/dgbbs_live/live/playlist.m3u8', 'DAEGU') },
  { id: 'bbs-gwangju', name: 'BBS 광주불교방송', regions: ['gwangju'], ...bbs('http://live.cdn.smilecdn.com:1935/kjbbs1_live/live/playlist.m3u8', 'KWANGJU') },
  { id: 'bbs-jeju', name: 'BBS 제주불교방송', regions: ['jeju'], ...bbs('http://kdbmobile.clouducs.com:1935/jeju/jeju.stream_aac/playlist.m3u8', 'JEJU') },
  // CPBC 가톨릭평화방송
  { id: 'cpbc-seoul', name: 'CPBC 가톨릭평화방송', regions: ['seoul'], ...cpbc('http://onair1.cpbc.co.kr:1935/live/_definst_/Instreamer.stream_aac/playlist.m3u8', '01') },
  { id: 'cpbc-busan', name: 'CPBC 부산가톨릭평화방송', regions: ['busan'], ...cpbc('http://pbcradio.dynamicsmart.com:1935/radio/bscpbc-radio/index.m3u8', '05') },
  { id: 'cpbc-daegu', name: 'CPBC 대구가톨릭평화방송', regions: ['daegu'], ...cpbc('http://live.dgcpbc.co.kr/dgcpbclive/livestream/playlist.m3u8', '03') },
  { id: 'cpbc-gwangju', name: 'CPBC 광주가톨릭평화방송', regions: ['gwangju'], ...cpbc('http://pbcradio.dynamicsmart.com:1935/radio/kjpbc2/index.m3u8', '04') },
  // WBS 원음방송 (Icecast MP3)
  { id: 'wbs-seoul', name: 'WBS 서울원음방송', regions: ['seoul'], ...wbs('https://wbsradio.kr/wbs-seoul', '서울') },
  { id: 'wbs-busan', name: 'WBS 부산원음방송', regions: ['busan'], ...wbs('https://wbsradio2.kr/wbs-b', '부산') },
  { id: 'wbs-daegu', name: 'WBS 대구원음방송', regions: ['daegu'], ...wbs('https://wbsradio2.kr/wbs-d', '대구') },
  { id: 'wbs-gwangju', name: 'WBS 광주원음방송', regions: ['gwangju'], ...wbs('https://wbsradio2.kr/wbs-g', '광주') },
  { id: 'wbs-jeonbuk', name: 'WBS 전북원음방송', regions: ['jeonbuk'], ...wbs('https://wbsradio2.kr/wbs-j', '전북') },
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
