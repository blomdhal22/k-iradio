# k-iradio 작업 안내 (AI 도구 공통)

국내 라디오를 한 페이지에서 듣는 웹 라디오다. Node 서버(`server.js`)와 Cloudflare Worker(`src/worker.js`)가 `src/api.js`를 함께 쓰고, 화면은 프레임워크 없는 HTML·CSS·JS(`public/`)다.

## 먼저 읽을 것

문서 목록과 ID 체계는 [doc/README.md](doc/README.md)에 있다. 문서가 길므로 필요한 곳만 찾아 읽는다.

| 알고 싶은 것 | 문서 |
|---|---|
| 기능 목록과 범위 | `doc/02-requirements.md` (`FR-xx`) |
| 그렇게 정한 까닭, 디렉터리 구조 | `doc/04-architecture.md` (`ADR-xx`) |
| 방송사·외부 자료 조사 | `doc/03-research.md` |
| API / 채널 데이터 / 화면 | `doc/05` / `doc/06` / `doc/07` |
| 확인할 항목과 지난 결과 | `doc/10-test-plan.md` (`TC-xx`) |
| 위험과 알려진 문제 | `doc/11-risks-and-issues.md` |
| 진행 중인 기능(확정 전, 있을 때만) | `doc/plans/` |

## 꼭 지킬 것

- **`main`에 push하면 바로 배포된다.** 다른 브랜치도 push하면 공개 미리보기 주소가 생긴다.
- 커밋, push, 배포는 운영자가 지시할 때만 한다(이슈의 `@claude` 작업은 `.github/workflows/claude.yml`을 따른다). 개발은 `k-iradio-next`나 거기서 만든 브랜치에서 한다.
- 새 의존성을 넣지 않는다. 꼭 필요하면 먼저 묻는다.
- 운영자가 3000번 포트 서버를 쓰고 있다. 끄거나 재시작하지 말고, 시험 서버는 다른 포트(`PORT=3871`)로 띄운다. `pkill node`처럼 한꺼번에 끄지 않는다.
- 이 저장소는 공개다. 비밀값, 개인 정보, 토큰이 든 스트림 주소, 이용 허락을 받지 않은 저작물(캡처 포함)을 넣지 않는다.
- `doc/`에 "운영자 결정"으로 적힌 것은 묻지 않고 바꾸지 않는다.

## 코드

- ES Modules, 들여쓰기 2칸, 작은따옴표. 화면 글자와 주석은 한국어.
- 주석은 1~2줄로 계약(받는 것, 돌려주는 것, 단위)이나 까닭만 쓴다. 긴 설명과 이력은 `doc/`에 쓰고 `04 ADR-41`처럼 번호로 가리킨다.
- `public/ch/`, `public/region/`, `public/vendor/`는 `npm run build`가 만든다. 직접 고치지 않는다. `public/index.html`을 고치면 빌드한다.

## 확인

| 명령 | 하는 일 |
|---|---|
| `npm install && PORT=3871 npm start` | 로컬 실행 |
| `node --check 파일` | 문법 검사 |
| `npm run build` | 채널·권역 페이지 만들기 |
| `npm run check -- 채널id` | 스트림 점검. 채널을 고치면 반드시 |
| `npm run cf:check` | Worker 빌드 확인(배포하지 않음) |

- 단위 시험(`tests/`, `make test`)은 운영자 PC에만 있고 저장소에는 없다. 있으면 돌리고, 없으면 `doc/10`의 해당 항목으로 확인한 뒤 무엇을 확인하지 못했는지 밝힌다.
- 화면을 고치면 320·390·768·1100px, 라이트·다크에서 본다. 아이폰 Safari는 PC Chrome과 다르게 동작할 때가 있으니(04 ADR-41) 실제 기기 확인이 필요하면 운영자에게 알린다.

## 문서 고치기

- 한 가지 사실은 한 곳에만 적고, 다른 곳에서는 번호로 가리킨다.
- 기능이 바뀌면 02·10과 관련 문서를 함께 고치고, `doc/README.md`의 변경 이력과 `CHANGELOG.md`에 한 줄씩 더한다.
- 새 기능은 `doc/plans/`에서 시작한다. 규칙은 doc/README.md의 "진행 중인 기능"에 있다.

## 보고

한국어로, 결과부터 짧게. 확인하지 못한 것은 그렇다고 적는다.
