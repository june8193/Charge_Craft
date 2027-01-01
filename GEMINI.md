# Charge_Craft 에이전트 규칙 (GEMINI.md)

## TDD (Test Driven Development) 규칙

- **개발 절차 (Red-Green-Refactor)**:
  1. **Red**: 구현 전 실패하는 테스트를 먼저 작성합니다.
  2. **Green**: 테스트를 통과하는 최소한의 코드를 작성합니다.
  3. **Refactor**: 테스트 통과 상태를 유지하며 코드를 개선(리팩토링)합니다.
- **검증 원칙**: 기능 추가나 버그 수정 완료 시 관련 테스트를 실행해 모두 통과하는지 확인합니다.
- **테스트 격리**: 테스트는 반드시 격리된 환경(임시 디렉토리, 인메모리 등)에서 수행하며, 실제 데이터나 작업 파일에 영향을 주지 않도록 합니다.

## Agent skills

### Issue tracker

Local markdown under `.backlog/<feature-slug>/` (archived to `.backlog/done/<feature-slug>/` when all tickets are completed). See `docs/agents/issue-tracker.md`.

### Triage labels

Default canonical labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout (`GLOSSARY.md` + `docs/adr/` at repo root). See `docs/agents/domain.md`.

### UI Glossary

UI layout, floating windows, overlays, controls, and interaction states are documented in `docs/ui-glossary.md`.
- **참조**: UI 수정·개선 지시를 해석할 때 먼저 `docs/ui-glossary.md`를 읽고 문서의 표준 용어(대표 용어)와 코드 매핑을 기준으로 작업합니다.
- **자동 갱신**: `src/renderer/workbench/`에서 UI 컴포넌트·영역·화면 라벨·인터랙션 상태가 추가, 변경 또는 삭제되면 같은 작업 내에서 `docs/ui-glossary.md`도 함께 최신화합니다.

### Curriculum & stage content

스테이지 콘텐츠·매뉴얼·검증 시나리오를 추가하거나 수정한 뒤에는 `playtest-charge-craft` 스킬로 블라인드 인게임 자족성 검증을 완료해야 합니다.

## Browser Support 정책

- **Electron 데스크톱 앱 렌더러 (`src/renderer/`)**: Electron 35 (Chromium 134) 단독 타겟(`ADR-0007`)이므로 Chromium 134에서 네이티브 지원되는 기능(`dialog` + `closedby="any"`, `Popover API`(`auto`/`manual`), `scrollbar-color`/`scrollbar-width`, `content-visibility: auto`, `animation-timeline: scroll()`, `@supports` 게이팅된 CSS Anchor Positioning 등)을 불필요한 폴리필 없이 우선 사용합니다. jsdom 테스트 환경 등에서 최신 API가 없는 경우에만 최소 폴백(또는 Graceful degradation)을 둡니다.
  - **사용 금지**: Chromium 143+ 전용 기능(`interestfor`, `popover="hint"`, `focusgroup`, `container-type: anchored`)은 현재 Electron 버전에서 미지원이므로 도입하지 않습니다.
- **정적 홍보 페이지 (`promo/`)**: 범용 브라우저 대상이므로 `Baseline Widely Available` 기준을 유지합니다.

## Windows Git Worktree 규칙

- **정션(`mklink /J`) 생성 금지**: Git worktree에서 메인 레포의 `node_modules`나 `.toolchain`을 `mklink /J`(또는 `New-Item -ItemType Junction`)로 연결하지 않습니다. Windows Git의 `git worktree remove`가 정션 내부까지 재귀 삭제해 메인 레포의 파일이 전부 지워집니다.
- **의존성 설치**: worktree에서 의존성이나 툴체인이 필요하면 해당 worktree 내에서 독립적으로 `npm ci` / `npm run toolchain:setup`을 실행합니다.
- **worktree 삭제 전 점검**: 기존 worktree를 `git worktree remove`로 삭제하기 전에 `node_modules`·`.toolchain`이 정션(ReparsePoint)인지 확인하고, 정션이라면 반드시 `cmd /c rmdir "<경로>"`(`/s` 없이)로 링크만 먼저 해제한 뒤 삭제합니다.
