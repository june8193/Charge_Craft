# Spec: 플로팅 창 3방향 드래그 스냅 및 포커스 우선 런처 전환 (Floating Window Edge Snap & Focus-First Launcher)

## Problem Statement (문제 정의)

1. **수동 창 크기 조절의 번거로움**: 플레이어가 `메인 플로팅 에디터`와 `미션 브리핑 플로팅 창`(또는 `플로팅 데이터시트`, `테스트베드 플로팅 창`)을 화면에 5:5로 분할해 나란히 보려면 매번 창 위치와 크기를 일일이 드래그해 맞춰야 합니다. 기존 수동 `Snap Left` 버튼은 `메인 플로팅 에디터`에만 국한되어 있고, 폭을 화면 50%로 맞추지 못해 5:5 분할 작업에 활용할 수 없습니다.
2. **단일 노트북 화면에서의 창 전환 불편**: 1개 화면에서 `메인 플로팅 에디터`, `플로팅 데이터시트`, `미션 브리핑 플로팅 창`, `테스트베드 플로팅 창`을 오갈 때, `하단 도구 런처 바` 버튼을 클릭하면 다른 창 뒤에 가려진 창이 맨 앞으로 올라오는 대신 바로 최소화·닫기 처리되거나 복원 시 최상단 포커스를 받지 못해 작업 흐름이 끊깁니다.
3. **창 프레임 기능 불일치**: `보조 플로팅 에디터`와 `플로팅 오실로스코프`는 공용 `플로팅 창 프레임`을 사용하지 않아 8방향 리사이즈, 최대화/복원, 공통 드래그 스냅 동작이 다른 창과 일관되지 않습니다.

## Solution (해결 방안)

1. **공용 창 프레임 통일**: 6개 플로팅 창(`Main Editor`, `Secondary Editor`, `Datasheet`, `Oscilloscope`, `Testbed`, `Briefing`) 모두 공용 `플로팅 창 프레임`을 사용하도록 통일해 8방향 리사이즈·최대화·공통 드래그 스냅을 일관 지원하고, 타이틀바의 불필요한 수동 `Snap Left` 버튼은 제거합니다(`Oscilloscope`의 `Snap Bottom` 버튼은 유지).
2. **3방향 드래그 모서리 스냅 + 고스트 프리뷰**: 어떤 플로팅 창이든 타이틀바를 화면 좌측 끝(좌 50%), 우측 끝(우 50%), 상단 끝(최대화)으로 드래그하면 반투명 스냅 고스트 프리뷰가 표시되고, 놓으면 해당 영역에 정렬·고정됩니다. 스냅된 창을 다시 드래그해 떼어내면 이전 자유 배치 크기로 복원됩니다.
3. **중앙 분할선(Split Divider) 비율 조절**: 좌측 스냅 창과 우측 스냅 창이 동시에 열려 있을 때 두 창 경계에 드래그 가능한 중앙 분할선을 표시해 `30:70` ~ `70:30` 범위(기본 `50:50`)로 양쪽 창 비율을 한 번에 조절할 수 있습니다.
4. **하단 도구 런처 바 포커스 우선 전환**: `하단 도구 런처 바` 클릭 시 닫힘/최소화 상태이거나 다른 창 뒤에 가려진 창은 항상 최상단으로 열고 포커스하며, 이미 최상단에 포커스된 창일 때만 최소화되도록 개선합니다.

## User Stories (사용자 스토리)

1. As a player, I want to drag any floating window's titlebar to the left or right screen edge with a visual ghost preview, so that I can arrange a 5:5 split (e.g., Main Editor + Mission Briefing) without manual resizing.
2. As a player, I want to drag a floating window's titlebar to the top edge (below the Top HUD) to maximize it, and drag any snapped or maximized window away to restore its previous floating size, so that window placement feels natural and reversible.
3. As a player, I want to drag a center split divider between left-snapped and right-snapped windows, so that I can adjust the split ratio smoothly between 30:70 and 70:30 while keeping both windows aligned.
4. As a player on a single laptop screen, I want clicking a buried or minimized window in the bottom Tool Launcher Bar to bring it to the front (and only minimize it when it is already focused on top), so that I can switch effortlessly between Editor, Briefing, Datasheet, and Testbed without extra clicks.
5. As a player, I want Secondary Editor and Oscilloscope to share the same 8-direction resize, maximize, and edge-snap behaviors as the other floating windows, without cluttered left/right snap buttons in window titlebars (while preserving Oscilloscope's `Snap Bottom` button).
6. As a player, I want my snap state and split ratio to persist across reloads and adapt cleanly when the viewport resizes, so that my workspace layout is never lost or broken.

## Implementation Decisions (구현 결정사항)

- **공용 창 프레임 (`FloatingWindowFrame`) 통일**:
  - 6개 플로팅 창 모두 공용 `FloatingWindowFrame`을 통해 타이틀바 드래그, 더블클릭 최대화, 최소화(`_`), 최대화/복원(`□`/`❐`), 8방향 리사이즈를 제공합니다.
  - 닫기(`×`) 버튼이 필요한 창(`Secondary Editor`, `Datasheet`, `Oscilloscope`)과 추가 타이틀바 액션(`Oscilloscope`의 `Snap Bottom`)은 선택적 props/슬롯으로 지원합니다.
  - `Main Editor` 타이틀바의 기존 수동 `Snap Left` 버튼은 제거하고, 모든 창 타이틀바에 좌/우 스냅 버튼을 두지 않습니다.

- **레이아웃 스키마 확장 (인터랙티브 프로토타입 확정 스키마)**:
  ```ts
  // 인터랙티브 프로토타입(floating-snap-prototype.html)에서 확정된 스냅·분할 비율 모델
  type SnapEdge = 'left' | 'right' | null;

  // FloatingWindowState 확장 필드:
  //   snapEdge?: SnapEdge  (기존 레거시 세이브의 isSnappedLeft: true 는 로드/정규화 시 snapEdge: 'left'로 매핑)
  // WorkbenchLayout 확장 필드:
  //   splitRatio?: number  (기본값 0.5, 허용 클램핑 범위 0.3 ~ 0.7)
  ```

- **3방향 드래그 스냅 존 & 상태 전이**:
  - 드래그 중 포인터가 화면 좌측 가장자리 임계치 이내이면 `left`, 우측 가장자리 임계치 이내이면 `right`, 상단 HUD 바로 아래 상단 가장자리 임계치 이내이면 `maximized` 스냅 존으로 판정해 반투명 고스트 프리뷰를 표시합니다.
  - 드롭 시 `left` / `right` / `maximized` 상태를 적용하고, 스냅 전 자유 배치 좌표를 `restoreBounds`에 저장합니다.
  - `left` 영역은 `x: 0`, `width: Math.round(viewport.width * splitRatio)`, `right` 영역은 `x: leftWidth`, `width: viewport.width - leftWidth`, `y`/`height`는 상단 HUD(`44px`)와 하단 런처 바(`52px`) 사이 가용 작업 영역을 채웁니다.
  - 스냅 또는 최대화된 창을 타이틀바에서 다시 드래그하기 시작하면 `restoreBounds` 크기로 복원하고 커서 상대 위치에 맞춰 자연스럽게 언스냅합니다.
  - 창을 수동으로 8방향 리사이즈하거나 뷰포트 크기가 변경될 때, 스냅 상태 해제 또는 `splitRatio` 기준 재정렬을 일관되게 처리합니다.

- **중앙 분할선 (Split Divider)**:
  - 현재 열려 있고 최소화되지 않은 창 중 `snapEdge === 'left'`인 창과 `snapEdge === 'right'`인 창이 동시에 1개 이상 존재할 때만 두 영역 경계(`x = leftWidth`)에 중앙 분할선을 렌더링합니다.
  - 분할선을 드래그하면 `splitRatio`를 `0.3` ~ `0.7` 범위로 클램핑해 갱신하고, 좌/우 스냅된 모든 창의 너비와 좌표를 즉시 동기화합니다.

- **하단 도구 런처 바 포커스 우선(Focus-first) 정책**:
  - 대상 창이 닫혀 있거나(`!isOpen`) 최소화(`isMinimized`)되어 있으면 창을 열고(`isOpen: true, isMinimized: false`) `withFocusedWindow`로 최상단 `zIndex`를 부여합니다.
  - 대상 창이 열려 있고 최소화되지 않았으나 현재 표시 중인 창들 중 최상단 `zIndex`가 아니면, 최소화하지 않고 `withFocusedWindow`로 최상단으로 가져옵니다.
  - 대상 창이 이미 열려 있고 표시 중인 창들 중 최상단 `zIndex`일 때만 `isMinimized: true`로 최소화합니다.
  - 각 창은 사용자가 마지막에 둔 위치·크기·스냅 상태를 그대로 유지합니다.

- **아키텍처 및 용어집 동기화**:
  - ADR-0005의 100% 풀스크린 `TestbedStage` 및 `Peek` 투명화 불변식(`테스트베드 플로팅 창`은 `Peek` 대상에서 제외)을 유지합니다.
  - UI 동작 및 컨트롤 변경 시 `docs/ui-glossary.md`를 함께 최신화합니다.

## Testing Decisions (테스트 결정사항)

- 검증 기준: 내부 구현 세부사항이 아닌 레이아웃 상태 전이 계약과 사용자 관점의 DOM·포인터 인터랙션 결과를 검증합니다.
- 사전 합의된 테스트 심(Pre-agreed Seams):
  1. **레이아웃 상태 전이 & 영속화 심 (`WorkbenchLayout` / `WorkspacePersistence`)**:
     - `Catches`: 3방향 스냅(`left`/`right`/`maximized`) 경계 계산, `splitRatio` 클램핑(`0.3`~`0.7`), 언스냅 시 `restoreBounds` 복원, 뷰포트 리사이즈 시 스냅 재정렬, 레거시 `isSnappedLeft` 세이브 호환 및 저장/복원 회귀.
     - `Misses`: 포인터 드래그 이벤트 처리, 스냅 고스트 프리뷰 DOM 표시, 런처 클릭 시 DOM `zIndex` 상호작용.
  2. **워크벤치 셸 통합 UI 심 (`WorkbenchShell` + `@testing-library/react` + 인메모리 워크스페이스 브리지)**:
     - `Catches`: 6개 플로팅 창 전체의 공용 프레임(8방향 리사이즈·최대화·닫기), 드래그→고스트 프리뷰→3방향 스냅/언스냅, 중앙 분할선 드래그로 좌/우 창 동시 리사이즈, 하단 도구 런처 바 포커스 우선 전환(열기/복원/최상단 포커스/최소화), `Main Editor` 수동 `Snap Left` 제거 및 `Oscilloscope` `Snap Bottom` 유지.
     - `Misses`: 실제 Electron/Chromium 창에서의 픽셀 단위 CSS 시각 렌더링 및 트랜지션 애니메이션.
- 참고할 기존 테스트 패턴(Prior art): 기존 `WorkspacePersistence` 순수 단위 테스트 및 `WorkbenchShell` 기반 플로팅 창 컨트롤 통합 테스트.

## Out of Scope (범위 제외 사항)

- 상단 HUD 또는 하단 바의 원클릭 레이아웃 프리셋 버튼
- 창 전환 및 스냅용 키보드 단축키 (`Alt+1~6`, `Alt+←/→` 등)
- 4개 모서리 1/4 분할 스냅 및 우측 탭 도킹 컨테이너
- 창 열기 시 좌측 스냅 상태에 따른 우측 자동 강제 스냅
- 타이틀바 좌/우 스냅 버튼
