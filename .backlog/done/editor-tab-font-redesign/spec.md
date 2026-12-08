# Spec: 에디터 탭 타이포그래피 통일 및 에디터 연결형 탭 UI 개선

## Problem Statement (문제 정의)

1. **고정폭 폰트 폴백으로 인한 한글 문서 탭 이질감**: 현재 `에디터 상단 바 (Tab Bar)`의 탭 라벨이 코드용 모노스페이스 폰트 토큰(`--cc-font-mono`, `JetBrains Mono`)을 사용하고 있어, `Reference Manual` (`Docs & Help`)의 한글 매뉴얼·개념 탭 제목을 열면 한글 글리프가 없는 모노스페이스 폰트 특성상 OS 기본 고정폭 한글 폰트(Windows 굴림 계열)로 폴백되어 영문·숫자와 한글 간 조형이 크게 어긋납니다.
2. **2줄 줄바꿈 찌그러짐 및 파일·문서 시각적 구분 부재**: 탭 라벨에 1줄 고정(`nowrap`)과 최대 폭 말줄임(`ellipsis`) 처리가 없어 긴 `Reference Manual` 섹션 제목이 좁은 탭 높이 안에서 가운데 정렬 2줄로 줄바꿈되며 상하가 답답하게 눌립니다. 또한 탭 앞쪽에 파일 확장자(`.c`, `.h`, `Makefile`)와 문서를 구분하는 아이콘이 없어 열린 코드 파일과 참조 문서 탭을 한눈에 식별하기 어렵습니다.
3. **딱딱한 박스형 탭 경계 및 분할 패인·보조 창 불일치**: 탭 목록 간 `gap`과 직각 `border-right` 박스 테두리가 동시에 적용되어 있고 라벨 버튼과 닫기(`×`) 버튼의 호버 영역이 분리되어 탭 간 경계가 분절되어 보입니다. 아울러 좌·우 2패인 분할 상태에서 현재 입력 포커스를 가진 패인의 활성 탭이 비활성 패인과 동일하게 강조되며, 새 창으로 분리된 `보조 창 뷰 (AuxiliaryWindowView)` 헤더 타이틀 역시 모노스페이스 폰트에 머물러 메인 에디터 탭과 시각적 일관성이 깨집니다.

## Solution (해결 방안)

기존 징크(Zinc) + 스틸블루 다크 팔레트와 VS Code 도킹 워크벤치 + 보조 창 구조(ADR-0008)를 유지하면서, 인터랙티브 프로토타입 검증으로 확정된 **에디터 연결형 탭(Style A) + `Pretendard Variable` 타이포그래피 통일 + 파일/문서 구분 벡터 SVG 아이콘 + `210px` 1줄 말줄임**을 적용합니다:

1. **`Pretendard Variable` (`--cc-font-ui`, `12.5px`) 타이포그래피 통일 및 1줄 말줄임**:
   - 코드 파일 탭, `Reference Manual` 문서·개념 탭, `보조 창 뷰 (AuxiliaryWindowView)` 헤더 타이틀 모두 UI 산세리프 토큰(`--cc-font-ui`, `12.5px`, `letter-spacing: -0.01em`)으로 통일하여 왼쪽 `파일 탐색기 사이드바 (ExplorerSidebar)`와 일관된 한글·영문 혼용 가독성을 확보합니다.
   - 탭 라벨은 항상 1줄(`nowrap`)로 고정하고 최대 폭 `210px` 초과 시 말줄임(`...`) 처리하되, 전체 제목 호버 툴팁(`title`)과 다중 탭 가로 스크롤을 유지합니다.
2. **파일·문서·오실로스코프 구분 순수 벡터 SVG 아이콘 도입**:
   - 코드 파일(`.c`, `.h`, `Makefile`, 일반 파일)과 `Reference Manual` 문서 탭(`doc`), 보조 창 `Oscilloscope`(`scope`)를 구분하는 순수 벡터 `<path>` 기반 SVG 아이콘(`aria-hidden="true"`)을 제공하여 텍스트 콘텐츠 오염 없이 탭 유형을 즉시 식별하게 합니다.
3. **에디터 연결형(Style A) 탭 크롬 · 닫기 버튼 호버 노출 · 2패인 포커스 구분**:
   - 탭 바 높이를 `36px`로 여유 있게 조정하고 박스 간 `gap`을 제거합니다. 활성 탭은 상단 `2px` 스틸블루 액센트 라인(`--cc-accent-border`)과 함께 에디터 본문 배경(`--cc-code-bg`)으로 바닥 구분선 없이 자연스럽게 이어지며, 비활성 탭 사이는 은은한 세로 헤어라인으로만 구분합니다.
   - 라벨과 닫기 버튼을 하나의 탭 컨테이너 호버로 통합하고, 단색 `close` SVG 닫기 버튼은 비활성 탭에서 기본 숨김 처리 후 탭 호버·포커스 시(활성 탭은 상시) 노출합니다.
   - 2패인 분할 시 비활성 패인의 활성 탭 상단 액센트와 텍스트 명도를 톤다운해 현재 포커스 패인을 명확히 구분합니다.

## User Stories (사용자 스토리)

1. As a player, I want both firmware file tabs and Korean Reference Manual tabs to render in crisp `Pretendard Variable` (`12.5px`) typography instead of falling back to OS monospace Korean fonts, so that mixed Korean/English/hex titles look natural and readable.
2. As a player, I want long Reference Manual tab titles to stay on a single line with clean `210px` ellipsis truncation and full-title hover tooltips, so that tab labels never wrap into cramped two-line blocks.
3. As a player, I want distinct vector SVG icons for `.c`, `.h`, `Makefile`, generic files, and Reference Manual tabs matching the Explorer tree's color language, so that I can tell code files and reference docs apart at a glance.
4. As a player, I want the active tab to merge seamlessly into the editor surface with a `2px` top accent bar, unified full-tab hover feedback, and a close button that stays tucked away on inactive tabs until hover, so that tab separation feels smooth and modern.
5. As a player working in a 2-pane split view (such as viewing `src/main.c` alongside a GPIO datasheet), I want the unfocused pane's active tab accent dimmed relative to the focused pane, so that I always know which pane currently has focus.
6. As a player popping out a file, Reference Manual doc, or Oscilloscope into an auxiliary window, I want the auxiliary window header to use the same `Pretendard Variable` title font and target SVG icon, and as a maintainer I want the UI glossary kept in sync.

## Implementation Decisions (구현 결정사항)

- **타이포그래피 및 1줄 말줄임 규칙**:
  - 에디터 탭 버튼과 보조 창 헤더 타이틀의 폰트를 `--cc-font-ui`(`12.5px`, `letter-spacing: -0.01em`, 비활성 `400` / 활성 `500`)로 일원화합니다.
  - 탭 라벨은 `white-space: nowrap`, `max-width: 210px`, `overflow: hidden`, `text-overflow: ellipsis`를 적용하고 버튼의 `title` 속성에 전체 라벨을 유지합니다.
- **프로토타입 확정 탭·보조 창 아이콘 타겟 계약**:
  - 프로토타입 검증에서 확정된 탭/보조 창 공용 아이콘 타겟 형태는 다음과 같습니다:
    ```ts
    type EditorTabIconTarget =
      | { kind: 'file'; path: string }
      | { kind: 'doc' }
      | { kind: 'scope' };
    ```
  - `file` 타겟은 파일명 기준으로 `c-source`(`*.c`, 스틸블루), `header`(`*.h`, 퍼플), `makefile`(`Makefile`, 오렌지), `generic`(뮤트 그레이) 변형을 판별해 `Explorer` 트리와 동일한 색감으로 표현합니다.
  - **텍스트 오염 방지 불변식**: 파일 배지(`C`/`H`/`M`), 문서 책 아이콘(`doc`), 오실로스코프 파형 아이콘(`scope`), 탭 닫기 아이콘(`close`) 모두 `<text>` 노드를 포함하지 않는 **순수 SVG `<path>` 벡터**(`aria-hidden="true"`)로 렌더링하여 탭 버튼 및 타이틀 요소의 `textContent`가 순수 파일 경로/제목 문자열만 유지하도록 보장합니다.
- **에디터 연결형(Style A) 크롬 및 `overflow-x: auto` 클리핑 회피**:
  - 가로 스크롤 컨테이너(`overflow-x: auto`) 내부에서 음수 하단 마진(`margin-bottom: -1px`)이 암묵적 세로 클리핑에 잘리는 브라우저 제약을 피하기 위해, 탭 바 하단 경계선은 `inset 0 -1px 0 var(--cc-border-subtle)` 내부 그림자로 처리하고 활성 탭(`height: 100%`, 불투명 `var(--cc-code-bg)`, `box-shadow: none`)이 해당 바닥선만 덮어 에디터 본문과 경계 없이 연결되도록 설계합니다.
  - 비활성 탭 간 경계는 미세한 세로 헤어라인으로 완화하고, 호버 배경은 탭 외곽 컨테이너 단위로 통합 적용합니다.
  - 기존 테마 토큰 불변식(`:root` 정의 `--cc-*` 토큰만 참조, 금지된 하드코딩 네이비/스카이 색상 미사용, 탭 버튼 `120ms` 트랜지션 및 `:active` `translateY(1px)` 눌림 피드백)과 모든 기존 접근성/테스트 식별자·드래그 앤 드롭·우클릭 컨텍스트 메뉴 계약을 그대로 보존합니다.
- **2패인 포커스 차등화 및 보조 창·용어 사전 동기화**:
  - 2패인 분할 시 비활성 패인(`:not(.is-active-pane)`)의 활성 탭 상단 `2px` 라인을 `--cc-border-strong`으로 톤다운하고 라벨 명도를 한 단계 낮춰 활성 패인과 시각적으로 구분합니다.
  - 보조 창 헤더 타이틀 그룹에 동일 아이콘 계약을 연결하고, 변경된 화면 요소와 인터랙션 상태를 `docs/ui-glossary.md`에 반영합니다.

## Testing Decisions (테스트 결정사항)

- **검증 기준**: 내부 스타일 구현 세부가 아닌 공개 컴포넌트의 렌더링 결과(유형별 아이콘 식별, 라벨 텍스트 무결성, 닫기·전환·분할·드래그 앤 드롭·보조 창 동기화 동작)와 스타일시트 디자인 토큰 불변식을 검증합니다.
- **사전 합의된 테스트 심(Pre-agreed Seams)**:
  1. **에디터 패인 · 워크벤치 통합 렌더러 테스트 심 (`PaneWorkspace` & `WorkbenchShell` + 인메모리 브리지, Testing Library + jsdom)**:
     - Catches: `.c`/`.h`/`Makefile`/일반 파일 및 `Reference Manual` 문서 탭별 구분 SVG 아이콘 노출, 벡터 아이콘 적용 후 탭·활성 파일 라벨 `textContent` 무결성, 미저장(`●`) 표시, 단색 SVG 닫기 버튼을 통한 탭 닫기, 2패인 분할 포커스 상태 클래스(`is-active-pane`) 전환 및 탭 드래그 앤 드롭·우클릭 메뉴 회귀.
     - Misses: 실제 Chromium 엔진의 `Pretendard Variable` 글리프 렌더링 품질, `210px` 픽셀 폭 말줄임 계산, CSS `:hover` 시 닫기 버튼 투명도 전환 외형.
  2. **보조 창 뷰 동기화 렌더러 테스트 심 (`AuxiliaryWindowView` + 인메모리 브리지, Testing Library + jsdom)**:
     - Catches: 보조 창 분리 대상(`file` / `doc` / `scope`)별 헤더 구분 SVG 아이콘 노출, 타이틀 텍스트 무결성, 미저장 인디케이터 동기화 및 메인 창 복귀 동작 회귀.
     - Misses: 실제 Electron 별도 OS 창에서의 시각적 폰트·배경 렌더링.
  3. **CSS 토큰 · 타이포그래피 정적 무결성 및 타입체크/빌드 심**:
     - Catches: 에디터 탭 및 보조 창 타이틀의 `--cc-font-ui` 적용 누락, 탭 라벨 1줄 고정·`210px` 말줄임 규칙 누락, `120ms` 트랜지션/`:active` 눌림 피드백 및 `--cc-*` 토큰 무결성 위반, TypeScript 타입 오류.
     - Misses: 런타임 사용자 포인터 상호작용.
- **참고할 기존 테스트 패턴(Prior art)**: 기존 `PaneWorkspace`, `AuxiliaryWindowPopout`, `WorkbenchShell`, `ThemeCssTokens` 테스트 스위트.

## Out of Scope (범위 제외 사항)

- 코드 에디터 본문(`CodeMirrorEditor`)이나 `Raw Log`/`.i Preview`/`UART0`/레지스터 값 영역의 모노스페이스(`JetBrains Mono`) 폰트 변경
- 하단 `진단·디버그 드로어 (DiagnosticsDrawer)` 탭 바 또는 좌측 `Explorer` 트리 레이아웃 변경
- 탭 드래그 앤 드롭 분할·이동·새 창 분리 상태 전이 규칙(`DockedWorkbenchLayout`) 자체의 동작 변경
- 탭 폭 사용자 드래그 리사이즈 또는 탭 고정(Pin) 기능 추가

## Further Notes (기타 참고사항)

- 도메인 용어는 `GLOSSARY.md`를 따르고, VS Code 도킹 워크벤치 및 Electron 보조 창 아키텍처(ADR-0008)를 준수합니다.
- 각 티켓 구현 시 `GEMINI.md`의 TDD(Red-Green-Refactor) 절차와 `docs/ui-glossary.md` 자동 최신화 규칙을 준수합니다.
