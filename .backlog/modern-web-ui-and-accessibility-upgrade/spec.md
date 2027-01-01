# Spec: 모던 웹 UI 표준화 및 접근성 업그레이드

## Problem Statement (문제 정의)

`Charge Craft` 렌더러 UI에 대한 정적 스캔(`legacy-scan`) 및 심층 감사 결과, 한국어 데스크톱 앱 사용자 경험·접근성·유지보수에 직접 영향을 주는 다음 7가지 이슈와 정책 공백이 확인되었다:

1. **한국어 IME 조합 중 `Enter` 조기 제출 결함**: 탐색기 인라인 생성/이름변경, 홈 새 세이브 이름 입력, 세이브 관리 이름 변경 3곳에서 IME 조합 여부 검사 없이 `Enter`를 즉시 확정해 한글 조합이 깨지거나 조기 제출된다.
2. **커스텀 `div` 모달 7종의 네이티브 `<dialog>` 미사용**: 스테이지 목표, 클리어, 세이브 관리, 홈 새 세이브, 테크 트리, 탐색기, 워크벤치 확인 모달이 모두 수동 백드롭·`Escape` 리스너·`z-index` 계층으로 구현되어 배경 `inert` 처리, 포커스 트랩, 닫힘 시 트리거 포커스 복귀가 누락되어 있다.
3. **`DiagnosticsDrawer` 하단 탭바 및 진단 카드 접근성 미비**: 8개 탭을 가진 하단 패널이 `tablist`/`tab`/`tabpanel`·로빙 방향키·좁은 폭 가로 스크롤/페이드 처리·비색상 활성 표시 없이 일반 버튼으로 구성되어 있으며, 잠긴 탭은 키보드 포커스가 막혀 해금 조건을 확인하기 어렵고 진단 카드는 비시맨틱 `div[role="button"]`에 `Space`를 `keydown`으로 처리한다.
4. **충돌하는 전역 스크롤바 CSS 및 저대비·고대비 미대응**: `scrollbar-width`/`scrollbar-color` 선언 직후 비표준 `::-webkit-scrollbar` 30줄이 중복되어 Chromium 134에서 죽은 CSS로 남고, 썸 색상이 어두운 배경 대비 3:1(WCAG 1.4.11) 기준에 미달하며 `prefers-contrast: more` 오버라이드가 없다.
5. **전역 `prefers-reduced-motion` 미대응**: 스피너, PCB 전류 흐름/펄스, `Verify` 펄스 애니메이션 및 트랜지션이 사용자의 모션 축소 OS 설정과 무관하게 상시 실행된다.
6. **수동 좌표 계산 팝오버/툴팁 및 온보딩 투어**: 인라인 개념 툴팁/팝오버가 고정 크기 가정 `getBoundingClientRect`와 전역 `document` 리스너로 동작하고, 스포트라이트 투어가 `document.body` 전체 `MutationObserver`와 4분면 `div` 백드롭에 의존한다.
7. **데이터 테이블 시맨틱·스티키 헤더·오프스크린 렌더링 미흡**: `CAN-FD`, `PLC/V2G`, `Build Pipeline`, 데이터시트 테이블에 `<caption>`/`<th scope="col">`/키보드 스크롤 영역/스티키 `thead`/`@container`가 빠져 있으며, 오프스크린 대량 섹션에 `content-visibility: auto`가 적용되지 않았다.

## Solution (해결 방안)

Electron 35(Chromium 134) 데스크톱 전용 앱(`ADR-0007`)과 범용 브라우저 대상 홍보 페이지(`promo`)의 브라우저 지원 정책을 명확히 문서화한 뒤, 확인된 7가지 이슈를 단계적 수직 슬라이스로 현대화한다.

1. **브라우저 지원 정책 명문화 & 한국어 IME 안전 제출**: `GEMINI.md`에 렌더러/홍보 페이지별 지원 기준을 기록하고, 3곳 입력 필드에 `isComposing || keyCode === 229` 가드 및 명시적 `<form>`/`submit` 구조를 적용한다.
2. **7종 모달의 네이티브 `<dialog>` 전환**: Top Layer, 배경 `inert`, 포커스 트랩, `Esc` 닫기, 포커스 복귀, `closedby="any"`(필요 모달), `overscroll-behavior: contain`, 안전한 파괴적 확인 `autofocus`를 표준 HTML로 위임한다.
3. **`DiagnosticsDrawer` 탭바 및 진단 카드 접근성 현대화**: WAI-ARIA `tablist`/`tab`/`tabpanel`, 로빙 방향키, 비색상 활성 언더라인, 단일행 가로 스크롤+페이드 힌트, `aria-disabled` 잠금 안내, 시맨틱 진단 카드 키보드 동작을 적용한다.
4. **표준 고대비 스크롤바 & 개별 `prefers-reduced-motion`**: 죽은 `::-webkit-scrollbar` 충돌 블록을 제거하고 3:1 대비 CSS 변수 기반 `scrollbar-color` + `prefers-contrast: more`를 적용하며, 모션 애니메이션을 개별 `prefers-reduced-motion` 분기로 전환한다.
5. **Popover API + `@supports` CSS Anchor Positioning**: 인라인 개념 팝오버를 `popover="auto"`로(WCAG 1.4.13 툴팁 보강), 스포트라이트 투어를 `<dialog popover="manual">` + 명시적 포커스 관리로 현대화한다.
6. **시맨틱 스티키 테이블 & 오프스크린 렌더링 최적화**: 테이블에 `<caption>`·`<th scope="col">`·키보드 스크롤 `role="region"`·스티키 `thead`·`@container`를 추가하고, 오프스크린 대량 섹션에만 `content-visibility: auto` + `contain-intrinsic-size`를 적용한다.

## User Stories (사용자 스토리)

1. As a 한글로 세이브 이름이나 파일 이름을 입력하는 플레이어, I want 조합 확정 `Enter`가 입력을 조기 제출하지 않고 완성된 이름 그대로 등록되길 원한다, so that 이름이 잘리거나 중복 생성되는 불편을 겪지 않는다.
2. As a 키보드 중심 또는 스크린 리더를 사용하는 플레이어, I want 모든 모달에서 포커스가 모달 내부에 안전하게 유지되고 `Esc`/닫기 후 원래 버튼으로 돌아오며, 파괴적 확인에서는 안전한 버튼이 기본 포커스되길 원한다, so that 배경 요소에 실수로 접근하거나 의도치 않은 삭제를 방지할 수 있다.
3. As a 하단 패널(`DiagnosticsDrawer`) 8개 탭을 넘나드는 플레이어, I want 좁은 창에서도 탭이 한 줄로 매끄럽게 스크롤·페이드되고 방향키로 이동할 수 있으며 잠긴 탭의 해금 조건도 키보드로 확인하길 원한다, so that 어떤 창 크기·입력 방식에서도 진단 도구를 빠짐없이 쓸 수 있다.
4. As a 저시력/고대비 또는 모션 민감 사용자, I want 스크롤바가 뚜렷하게 보이고 고대비 모드에서 더 강하게 대비되며, OS 모션 축소 설정 시 불필요한 반복 애니메이션이 멈추길 원한다, so that 눈의 피로와 어지러움 없이 장시간 학습할 수 있다.
5. As a 인라인 개념 도움말·온보딩 투어·패킷/심볼 테이블을 사용하는 플레이어, I want 팝오버가 Top Layer에서 잘리지 않고 열리고 `Esc`로 닫히며, 많은 패킷 행을 스크롤해도 헤더가 고정되고 버벅임 없이 열람하길 원한다, so that 빠르고 쾌적하게 분석할 수 있다.

## Implementation Decisions (구현 결정사항)

- **브라우저 지원 정책 기준 (`ADR-0007` 정합)**:
  - Electron 35(Chromium 134) 데스크톱 앱 렌더러에서는 네이티브 지원되는 `dialog` + `closedby="any"`, `Popover API`(`auto`/`manual`), `scrollbar-color`/`scrollbar-width`, `content-visibility: auto`, `animation-timeline: scroll()`, `@supports` 게이팅된 CSS Anchor Positioning을 불필요한 폴리필 없이 우선 채택한다.
  - jsdom 테스트 환경 등에서 `closedby` 등 최신 API가 없을 경우 안전하게 동작하는 최소 폴백(또는 Graceful degradation)을 둔다.
  - Chromium 143~151+ 전용 기능(`interestfor`, `popover="hint"`, `focusgroup`, `container-type: anchored`)은 현재 Electron 버전에서 미지원이므로 도입하지 않는다.
  - 정적 홍보 페이지(`promo`)는 범용 브라우저 `Baseline Widely Available` 기준을 유지한다.
- **UI 용어 사전 동기화 (`GEMINI.md`)**: 모달, 하단 패널 탭, 인라인 개념 오버레이, 온보딩 투어 인터랙션 상태가 변경되면 같은 작업 내에서 `docs/ui-glossary.md`를 최신화한다.
- **개별 모션 제어 불변식**: 전역 `animation-duration: 0.01ms` 해킹을 금지하고, 색상/배경 전환은 유지한 채 반복/공간 모션 애니메이션에만 개별 `prefers-reduced-motion` 미디어 쿼리를 적용한다.
- **`content-visibility: auto` 적용 제약**: 초기 뷰포트 상단(above-the-fold) 요소에는 적용하지 않고 오프스크린 대량 섹션에만 `contain-intrinsic-size`와 짝지어 적용한다.

## Testing Decisions (테스트 결정사항)

- **검증 기준**: 구현 내부 리스너 세부사항이 아니라, IME 조합 중 제출 방지, 모달/팝오버/탭/테이블의 ARIA·키보드·포커스 동작, 그리고 CSS 토큰·미디어쿼리·규칙 정합성을 TDD(`Red → Green → Refactor`)로 검증한다.
- **사전 합의된 테스트 심 (Pre-agreed Test Seams — 사용자 승인 완료)**:
  1. **워크벤치 모달·입력·탭·테이블·오버레이 RTL 통합 심 (Vitest + React Testing Library + 키보드/ARIA 속성 검증)**:
     - *Catches*: IME 조합 중(`isComposing`/`keyCode === 229`) 조기 제출, `<dialog>` 열림/닫힘/`Esc`/라이트 디스미스/포커스·`aria-labelledby` 회귀, `DiagnosticsDrawer` `tablist`/`tab`/`tabpanel`/방향키/잠긴 탭 접근성, 테이블 `caption`/`th[scope="col"]`/키보드 스크롤 영역 누락, `InlineConceptText`·`SpotlightOverlay` 팝오버/포커스 회귀.
     - *Misses*: 실제 Chromium 134 Top Layer 합성·CSS Anchor Positioning 물리 좌표·`scrollbar-color`/`prefers-reduced-motion` 실제 렌더링(CSS 규칙 검증 및 필요 시 Electron Playwright로 보완).
  2. **CSS 토큰·미디어쿼리·규칙 정합성 심 (`ThemeCssTokens` 및 스타일시트 계약 테스트)**:
     - *Catches*: 충돌하는 `::-webkit-scrollbar` 회귀, 3:1 미만 스크롤바 대비, `prefers-contrast: more`·`prefers-reduced-motion`·`@supports (position-area: ...)`·`overscroll-behavior: contain` 규칙 누락.
     - *Misses*: 픽셀 단위 시각 회귀.
- **참고할 기존 테스트 패턴 (Prior Art)**: 홈 화면 세이브 매니저, 스테이지 목표 다이얼로그, 클리어 모달, 빌드 진단 드로어, 테크 트리 오버레이, 스포트라이트 워크스루, 테마 CSS 토큰, CAN-FD 모니터 탭, PLC/V2G 분석기 탭 테스트.

## Out of Scope (범위 제외 사항)

- `promo` 정적 홍보 페이지 비주얼 리디자인
- 다크/라이트 테마 전환 기능 신규 도입
- Electron 메이저 버전 업그레이드 (Chromium 143~151+ 기능 선제 도입 제외)

## Further Notes (기타 참고사항)

- `01-browser-policy-and-ime-safe-enter-submit` 완료 후 `02~06` 티켓은 서로 독립적으로 병렬 진행 가능한 구조다(단, 공통 스타일시트 및 `docs/ui-glossary.md` 병합 충돌만 유의).
- `02~06` 완료 시 가능하다면 `legacy-scan`을 재실행해 정적 스캔 이슈 0건 해소를 확인한다.
