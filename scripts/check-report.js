// 정기 점검 결과를 지난번과 비교해 GitHub 이슈 하나("스트림 점검 현황")에 알린다.
//
//   node scripts/check-report.js result.json                  GitHub 이슈 갱신(GitHub Actions에서 실행)
//   node scripts/check-report.js result.json --state s.json   로컬 시험: 이슈 대신 파일에 상태를 두고 비교만
//
// GitHub Actions 서버는 미국에 있어서 해외 접속을 막는 채널은 늘 실패한다. 그래서 "지금 실패 목록"이 아니라
// "지난번과 달라진 것"만 알린다. 처음 돌 때는 기준만 정하고 알리지 않는다.
// - 새로 실패: 댓글 + 저장소 주인 호출(@주인) → GitHub 앱·메일 알림. 이슈가 닫혀 있으면 다시 연다.
// - 복구: 댓글만(호출 없음).
// - 달라진 것 없음: 이슈 본문의 현황 표만 갱신(알림 없음).
// 지난번 실패 목록은 이슈 본문 끝의 HTML 주석에 JSON으로 넣어 둔다(화면에는 보이지 않음).
//
// 환경 변수(GitHub Actions가 넣어 줌): GITHUB_TOKEN, GITHUB_REPOSITORY(주인/저장소), GITHUB_API_URL,
// GITHUB_SERVER_URL, GITHUB_RUN_ID

import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const LABEL = 'stream-check';
const TITLE = '스트림 점검 현황';
const STATE_RE = /<!-- stream-check-state:([A-Za-z0-9+/=]+) -->/;

// ---------------------------------------------------------------------------
// 비교(순수 함수)
// ---------------------------------------------------------------------------

// prev: { failing: { key: { label, note, since } } } 또는 null(처음)
export function compare(result, prev, now = result.checkedAt) {
  const current = new Map(result.results.map((r) => [r.key, r]));
  const failingNow = result.results.filter((r) => r.status === 'fail');
  const prevFailing = prev?.failing ?? {};

  // 처음에는 기준만 정한다(새 실패로 세지 않음).
  const newFailures = prev ? failingNow.filter((r) => !prevFailing[r.key]) : [];
  // 지난번 실패였고 이번에 실패가 아닌 것. 목록에서 빠진 채널(삭제)은 복구로 세지 않는다.
  const recovered = Object.entries(prevFailing)
    .filter(([key]) => current.has(key) && current.get(key).status !== 'fail')
    .map(([key, v]) => ({ key, label: v.label, status: current.get(key).status }));

  const failing = {};
  for (const r of failingNow) {
    failing[r.key] = { label: r.label, note: r.note, since: prevFailing[r.key]?.since ?? now };
  }

  const counts = { ok: 0, warn: 0, off: 0, fail: 0 };
  for (const r of result.results) counts[r.status]++;

  return { first: !prev, newFailures, recovered, state: { failing }, counts, checkedAt: result.checkedAt };
}

// ---------------------------------------------------------------------------
// 글
// ---------------------------------------------------------------------------

// 한국 시간. 실행 환경의 언어 데이터와 상관없이 같은 모양으로 쓴다(예: 2026-12-11 06:05).
const kstIso = (iso) => new Date(Date.parse(iso) + 9 * 3600 * 1000).toISOString();
const kst = (iso) => `${kstIso(iso).slice(0, 10)} ${kstIso(iso).slice(11, 16)} (한국 시간)`;
const day = (iso) => kstIso(iso).slice(0, 10);
const code = (s) => '`' + String(s).replace(/`/g, "'") + '`';
const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');

export function issueBody(diff, runUrl) {
  const { counts, state, checkedAt } = diff;
  const rows = Object.entries(state.failing)
    .sort((a, b) => a[1].since.localeCompare(b[1].since))
    .map(([key, v]) => `| ${cell(v.label)} | ${code(key.replace(/:radio$/, '').replace(/:bora$/, ' (보이는)'))} | ${cell(v.note)} | ${day(v.since)} |`);
  const encoded = Buffer.from(JSON.stringify(state)).toString('base64');
  return [
    `마지막 점검: **${kst(checkedAt)}**${runUrl ? ` ([실행 기록](${runUrl}))` : ''}`,
    '',
    `성공 ${counts.ok} · 경고 ${counts.warn} · 영상 없는 시간 ${counts.off} · **실패 ${counts.fail}**`,
    '',
    '이 이슈는 매일 아침 정기 점검(`.github/workflows/stream-check.yml`)이 고칩니다. 새로 고장 난 채널이 생기면 댓글로 알리고, 이슈가 닫혀 있으면 다시 엽니다.',
    '',
    '> 점검 서버는 미국에 있어서 해외 접속을 막는 채널(KBS 지역국 등)은 늘 실패로 나옵니다. 그래서 지난번과 **달라진 것**만 알립니다. 실패 목록에 있다고 한국에서 안 들리는 것은 아닙니다.',
    '',
    '고치려면: 이 이슈에 댓글로 `@claude 새로 실패한 채널의 원인을 찾아 고쳐 줘`처럼 쓰면 Claude가 조사해 수정 브랜치를 만듭니다(`.github/workflows/claude.yml`). 병합은 직접 합니다.',
    '',
    `### 지금 실패 (${rows.length})`,
    '',
    ...(rows.length ? ['| 채널 | id | 원인 | 실패 시작 |', '|---|---|---|---|', ...rows] : ['없음']),
    '',
    `<!-- stream-check-state:${encoded} -->`,
  ].join('\n');
}

// 알릴 것이 없으면 null
export function changeComment(diff, owner, runUrl) {
  if (diff.first) {
    return `점검 기준을 정했습니다. 지금 실패 ${diff.counts.fail}개(해외 접속 제한 포함)는 기준으로 두고, 다음 점검부터 **새로 실패한 채널**만 알립니다.`;
  }
  const lines = [];
  if (diff.newFailures.length) {
    lines.push(`${owner ? `@${owner} ` : ''}새로 실패한 채널 ${diff.newFailures.length}개${runUrl ? ` ([실행 기록](${runUrl}))` : ''}`, '');
    for (const r of diff.newFailures) lines.push(`- ${r.label} ${code(r.key)}: ${r.note}`);
  }
  if (diff.recovered.length) {
    if (lines.length) lines.push('');
    lines.push(`복구 ${diff.recovered.length}개`, '');
    for (const r of diff.recovered) lines.push(`- ${r.label} ${code(r.key)}`);
  }
  return lines.length ? lines.join('\n') : null;
}

// ---------------------------------------------------------------------------
// GitHub
// ---------------------------------------------------------------------------

function githubClient() {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY;
  if (!token || !repo) throw new Error('GITHUB_TOKEN과 GITHUB_REPOSITORY가 필요합니다(로컬 시험은 --state 파일).');
  const api = (process.env.GITHUB_API_URL || 'https://api.github.com').replace(/\/+$/, '');
  return async function gh(method, path, body) {
    const res = await fetch(`${api}/repos/${repo}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok && !(method === 'POST' && path === '/labels' && res.status === 422)) {
      throw new Error(`GitHub ${method} ${path}: ${res.status} ${await res.text()}`);
    }
    return res.status === 204 ? null : res.json();
  };
}

function readState(body) {
  const m = body?.match(STATE_RE);
  if (!m) return null;
  try {
    return JSON.parse(Buffer.from(m[1], 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

async function reportToGitHub(result) {
  const gh = githubClient();
  const owner = process.env.GITHUB_REPOSITORY.split('/')[0];
  const runUrl = process.env.GITHUB_RUN_ID
    ? `${process.env.GITHUB_SERVER_URL || 'https://github.com'}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
    : null;

  await gh('POST', '/labels', { name: LABEL, color: 'd93f0b', description: '정기 스트림 점검' });
  // 이 봇이 만든 이슈(라벨)를 열린 것·닫힌 것 모두에서 가장 최근 것 하나 찾는다.
  const issues = await gh('GET', `/issues?labels=${LABEL}&state=all&sort=created&direction=desc&per_page=5`);
  const issue = issues.find((i) => !i.pull_request) ?? null;

  const diff = compare(result, readState(issue?.body));
  const body = issueBody(diff, runUrl);
  const comment = changeComment(diff, owner, runUrl);

  let number;
  if (!issue) {
    number = (await gh('POST', '/issues', { title: TITLE, body, labels: [LABEL] })).number;
  } else {
    number = issue.number;
    const reopen = issue.state === 'closed' && diff.newFailures.length > 0;
    await gh('PATCH', `/issues/${number}`, { body, ...(reopen ? { state: 'open' } : {}) });
  }
  if (comment) await gh('POST', `/issues/${number}/comments`, { body: comment });
  return { diff, number, comment };
}

// ---------------------------------------------------------------------------
// 실행
// ---------------------------------------------------------------------------

function summary(diff) {
  return `실패 ${diff.counts.fail} (새로 ${diff.newFailures.length}, 복구 ${diff.recovered.length})${diff.first ? ' — 처음이라 기준만 정함' : ''}`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [file, ...rest] = process.argv.slice(2);
  if (!file) {
    console.error('사용법: node scripts/check-report.js result.json [--state state.json]');
    process.exit(2);
  }
  const result = JSON.parse(readFileSync(file, 'utf8'));
  if (result.filter) {
    console.error(`일부 채널(${result.filter})만 점검한 결과라 비교하지 않습니다. 전체 점검 결과를 주세요.`);
    process.exit(2);
  }
  const stateIndex = rest.indexOf('--state');
  if (stateIndex >= 0) {
    const stateFile = rest[stateIndex + 1];
    const prev = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : null;
    const diff = compare(result, prev);
    writeFileSync(stateFile, JSON.stringify(diff.state, null, 2));
    console.log(summary(diff));
    console.log('\n--- 이슈 본문 ---\n' + issueBody(diff, null));
    console.log('\n--- 댓글 ---\n' + (changeComment(diff, 'OWNER', null) ?? '(없음)'));
  } else {
    const { diff, number, comment } = await reportToGitHub(result);
    console.log(`${summary(diff)} → 이슈 #${number}${comment ? ', 댓글 남김' : ''}`);
  }
}
