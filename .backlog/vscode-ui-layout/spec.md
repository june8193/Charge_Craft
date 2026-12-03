# Spec: VS Code 도킹 워크벤치 UI 전환 및 Electron 보조 창(Pop-out)

## Problem Statement (문제 정의)

현재 `Charge Craft`의 `Lab & Code` 작업 공간은 풀스크린 `Testbed` 배경 위에 6개의 플로팅 창(`Main Editor`, `Testbed`, `Secondary Editor`, `Oscilloscope`, `Docs & Help`, `Briefing`)을 띄우는 구조로 되어 있다. 이 구조에서는 다음과 같은 사용성 문제가 발생한다.

1. **창 겹침과 수동 배치 부담**: 코드 편집, `Testbed` 조작, `Stage Briefing` 확인, `Reference Manual` 열람, `Oscilloscope` 파형 관찰을 동시에 수행할 때 창이 서로를 가려 매번 드래그·스냅·최소화/복원을 반복해야 한다.
2. **작업 흐름 단절**: `Tear-off` 보조 에디터와 3방향 스냅, 하단 런처 바가 있으나, 다중 `.c`/`.h` 파일 편집과 계측기·진단·문서 동시 열람 시 고정된 작업 맥락을 유지하기 어렵다.
3. **다중 모니터·외부 창 분리 한계**: 인앱 플로팅 창은 Electron 메인 창 경계 안에 갇혀 있어, 에디터 탭이나 `Oscilloscope`를 별도 모니터/창으로 분리해 넓게 보는 워크플로를 지원하지 못한다.

## Solution (해결 방안)

인앱 플로팅 창 시스템을 완전히 제거하고, `wiki-editor`와 같은 **100% VS Code 도킹 워크벤치 레이아웃**으로 전환한다. 동시에 에디터 탭(코드·매뉴얼)과 `Oscilloscope`는 별도 **Electron 보조 창(Pop-out)**으로 분리할 수 있도록 하여, 단일 창 도킹의 정돈된 조작성과 멀티 윈도우의 유연성을 모두 확보한다.

- **상단 바 (`Top HUD`)**: 기존 3개 모드 전환(`1. Lab & Code`, `2. Build Pipeline`, `3. Tech Tree & Cert`)과 인증·회귀 배지를 유지하고, 우측에 좌/하/우 패널 표시 토글 버튼을 추가한다. 네이티브 OS 타이틀바는 유지한다.
- **좌측 액티비티 바 + 왼쪽 사이드바**: `Explorer`(VFS 파일 트리), `Briefing`(`Stage Briefing` 단독 배치), `Docs & Help`(4탭 필터·통합 검색·목차 TOC) 3개 뷰를 전환·접기/펼치기 및 너비 드래그 리사이즈한다.
- **중앙 에디터 영역 (`PaneWorkspace`)**: 멀티 탭 + 좌·우 2패인 분할 + 탭 드래그 앤 드롭(순서 변경·패인 이동)을 지원한다. `Docs & Help` 본문은 중앙 에디터의 전용 탭으로 열어 코드와 나란히 열람할 수 있다.
- **하단 패널**: `Oscilloscope`, `Diag`, `Watch & MMIO`, `Raw Log`, `.i Preview`, `UART0` 탭을 통합하고, 높이 리사이즈·접기·최대화 및 **좌·우 분할**(`Oscilloscope` + `Watch & MMIO` 동시 열람, `Snapshot Cursor` 연동)을 지원한다.
- **오른쪽 사이드바**: **Testbed 전용 100%**로 배치하며, 너비 리사이즈 및 접기 시 우측 끝 얇은 세로 edge 탭으로 축소된다.
- **하단 상태바 (`Status Bar`)**: 현재 스테이지, 가상 MCU 실행 상태, 진단 카운트, Flash/SRAM 사용량을 상시 표시한다.
- **Electron 보조 창 (Pop-out)**: 탭 우클릭/아이콘 버튼(`새 창으로 분리`) 및 창 밖 드래그 아웃(에디터 탭)으로 분리하며, 보조 창을 닫으면 메인 창 도킹으로 자동 복귀하고 코드·시뮬레이션·스냅샷 상태를 실시간 동기화한다.

## User Stories (사용자 스토리)

1. As a player, I want a docked VS Code-style workbench without overlapping floating windows, so that I can focus on writing and debugging EVSE firmware instead of managing window positions.
2. As a player, I want an Activity Bar on the far left to switch between `Explorer`, `Briefing`, and `Docs & Help` (and collapse/expand the left sidebar by clicking the active icon), so that I only keep the context I need visible.
3. As a player, I want `Stage Briefing` to live exclusively in the left sidebar `Briefing` view, so that there is no duplicate briefing panel cluttering the right side.
4. As a player, I want `Docs & Help` to show search, 4-tab filters, and a table of contents in the left sidebar while opening the actual manual/concept content as a tab in the center editor, so that I can read technical specs side-by-side with my C code.
5. As a player, I want multi-tab editing with a left/right 2-pane split and drag-and-drop tab reordering and cross-pane movement, so that I can edit `.h` headers and `.c` modules together without the old `Tear-off` floating window.
6. As a player, I want `Testbed` to occupy 100% of the right sidebar (with drag resize and collapse to a slim edge tab), so that LEDs, voltage presets, and EVSE fault injectors are always cleanly accessible in one place.
7. As a player, I want `Oscilloscope`, `Diag`, `Watch & MMIO`, `Raw Log`, `.i Preview`, and `UART0` unified in a resizable/collapsible/maximizable bottom panel, with an option to split the bottom panel left/right for `Oscilloscope` + `Watch & MMIO`, so that I can inspect waveforms and register snapshots together.
8. As a player, I want top HUD toggles for left/bottom/right panels and a bottom Status Bar showing stage, MCU state, diagnostics count, and Flash/SRAM usage, so that I can toggle workspace regions quickly and monitor build/MCU health at a glance.
9. As a player, I want to pop out any editor tab (via button, context menu, or dragging out of the window) or the `Oscilloscope` into a separate Electron Auxiliary Window that automatically returns to the main dock when closed and stays synchronized in real time, so that I can use multiple monitors comfortably.
10. As an existing player, I want my saved workspace files from the previous floating-window layout to migrate cleanly into the new docked layout defaults, so that I do not lose my firmware code, stage progress, or milestone snapshots.

## Implementation Decisions (구현 결정사항)

### 1. 도킹 레이아웃 상태 모델 (`WorkbenchLayout` V2)
프로토타입(`vscode-ui-prototype.html`) 및 `wiki-editor`의 `PaneWorkspace` 패턴을 기반으로, 기존 6창 좌표(`windows: Record<WorkbenchWindowId, FloatingWindowState>`) 기반 레이아웃을 아래 도킹 스키마로 교체한다.

```ts
// 프로토타입 및 설계 합의에서 도출된 도킹 WorkbenchLayout 핵심 타입 형태
export type LeftSidebarView = 'explorer' | 'briefing' | 'docs';
export type BottomPanelTab = 'scope' | 'diag' | 'watch' | 'raw' | 'preprocessed' | 'uart0';
export type EditorTabKind =
  | { kind: 'file'; path: string }
  | { kind: 'doc'; tab: 'datasheet' | 'iec61851' | 'c_build' | 'concepts'; sectionId: string };

export interface EditorPaneState {
  tabs: EditorTabKind[];
  activeTabIndex: number;
}

export interface DockedWorkbenchLayout {
  schemaVersion: 2;
  activeMode: 'lab' | 'build_pipeline' | 'tech_tree';
  leftSidebar: { view: LeftSidebarView; isOpen: boolean; width: number };
  rightSidebar: { isOpen: boolean; width: number };
  bottomPanel: {
    isOpen: boolean;
    isMaximized: boolean;
    height: number;
    activeTab: BottomPanelTab;
    isSplitWatchOpen: boolean;
    splitRatio: number; // 0.3 ~ 0.7 (Oscilloscope : Watch & MMIO)
  };
  editor: {
    primaryPane: EditorPaneState;
    secondaryPane: EditorPaneState | null; // null이면 단일 패인
    activePane: 'primary' | 'secondary';
    splitRatio: number; // 0.25 ~ 0.75
  };
}
```

### 2. 상태 전이 규칙 및 불변식 (Invariants)
- **패널 크기 클램핑**: 뷰포트 크기에 따라 좌측 사이드바(`180px ~ min(480px, viewportW * 0.4)`), 우측 사이드바(`240px ~ min(520px, viewportW * 0.45)`), 하단 패널(`120px ~ min(480px, viewportH * 0.6)`) 범위를 강제한다.
- **액티비티 바 토글**: 이미 열린 뷰의 아이콘을 다시 클릭하면 `leftSidebar.isOpen`을 `false`로 접고, 닫혀 있거나 다른 뷰를 클릭하면 해당 뷰로 전환하며 `isOpen = true`로 펼친다.
- **2패인 에디터 축소 불변식**: `secondaryPane`의 마지막 탭이 닫히거나 다른 패인으로 이동되어 탭이 0개가 되면 `secondaryPane`은 즉시 `null`로 축소되고 `activePane`은 `'primary'`가 된다. `primaryPane`의 마지막 탭이 닫히고 `secondaryPane`이 존재하면 `secondaryPane`이 `primaryPane`으로 승격된다.
- **하단 패널 분할 불변식**: `isSplitWatchOpen === true`일 때는 좌측에 `Oscilloscope`, 우측에 `Watch & MMIO`를 나란히 렌더링한다. `1-1` 스테이지처럼 `Oscilloscope`가 잠금(`🔒`) 상태이면 하단 분할 토글은 비활성화되고 `Diag`가 기본 활성 탭이 된다.
- **기존 세이브 호환 마이그레이션**: `WorkspacePersistence`는 구형 플로팅 `WorkbenchLayout`(좌표 기반 V1)을 로드할 때 오류 없이 감지하여 기본 `DockedWorkbenchLayout`으로 안전하게 변환한다(플레이어 코드·스테이지 진행도·마일스톤 스냅샷·빌드 설정은 100% 보존).

### 3. Electron 보조 창 (Pop-out) 아키텍처
- **메인 창 단일 소유권**: 기존 단일 워크스페이스·시뮬레이션 Worker·스토리지 소유권은 메인 창이 유지한다. 보조 창은 렌더링/입력 위임 뷰로 동작하며 자체 파일 스토리지를 소유하지 않는다.
- **분리 대상 및 중복 방지**: 에디터 탭(`file` 또는 `doc`)과 `Oscilloscope`를 보조 창으로 분리할 수 있다. 동일 리소스(`file:<path>`, `doc:<tab>:<sectionId>`, `scope`)가 이미 보조 창에 열려 있으면 새 창을 만들지 않고 기존 보조 창을 포커스한다.
- **자동 복귀**: 보조 창을 닫으면 해당 탭(또는 `Oscilloscope` 도킹 상태)이 메인 창의 원래 위치로 자동 복귀한다. 메인 창이 닫히면 모든 보조 창이 함께 닫힌다.
- **드래그 아웃 지원**: 에디터 탭을 창 경계 밖에서 드롭할 때 메인 프로세스 창 생성 IPC를 통해 즉시 보조 창으로 분리한다.
- **실시간 동기화**: 메인↔보조 창 간 VFS 파일 내용 변경, 브레이크포인트, 실행 라인, 시뮬레이션 스냅샷/파형 프레임, `Snapshot Cursor` 선택 상태를 IPC 채널을 통해 양방향(또는 메인→보조 브로드캐스트 + 보조→메인 편집/커서 커맨드)으로 동기화한다.

### 4. 시각 테마·커리큘럼 잠금·ADR 관계
- **다크 하드웨어 팔레트 유지**: `Charge Craft` 고유의 다크 하드웨어 색상 토큰(`styles.css`)을 유지하면서 레이아웃 구조, 경계선, 패널 헤더, 탭 바, 상태바를 VS Code/`wiki-editor` 스타일로 정비한다.
- **잠금 슬롯 보존**: `1-1`의 `🔒 Oscilloscope`, `1-3` 이전의 `🔒 UART0`, `2-2` 이전의 `🔒 2. Build Pipeline`, Ch 4 이전의 `🔒 Makefile` 등 커리큘럼 진행도 기반 잠금 규칙을 도킹 UI의 각 위치에서 그대로 유지한다.
- **ADR-0005 대체**: 본 스펙은 ADR-0005의 플로팅 창 UI 결정을 도킹 워크벤치 + Electron 보조 창 결정으로 대체한다. 단, ADR-0005의 경량 이벤트 링버퍼 기반 읽기 전용 `Snapshot Cursor` 결정은 그대로 유지한다.

## Testing Decisions (테스트 결정사항)

- **검증 기준**: 내부 DOM 클래스나 구현 세부사항이 아니라 사용자 관점의 외부 동작(패널 열기/닫기, 탭 전환/분할/드래그 이동, 문서 딥링크, 파형 커서와 워치 연동, 보조 창 분리·복귀·동기화, 영속성 복원)을 검증한다.
- **사전 합의 테스트 심 (Pre-agreed Test Seams)**:
  1. **`WorkbenchShell` + `createInMemoryWorkspaceBridge` (렌더러 통합 심)**: Catches 도킹 레이아웃 렌더링, 사이드바·하단 패널 토글/리사이즈, 멀티 탭·2패인 분할·탭 DnD, Docs 에디터 탭 딥링크, 하단 패널 분할(`Oscilloscope`+`Watch & MMIO`) 및 스냅샷 커서 연동, 커리큘럼 잠금 슬롯, 리마운트 영속성 / Misses 실제 Chromium 픽셀 레이아웃/오버플로, OS 네이티브 창 생성 및 실제 Electron IPC 전송.
  2. **`WorkspacePersistence` / `WorkbenchLayout` 순수 상태·마이그레이션 심 (유닛 심)**: Catches 패널 크기 클램핑, 패인/탭 상태 전이(분할·순서 변경·이동·마지막 탭 닫힘 축소), 하단 분할 불변식, 기존 플로팅 세이브 파일의 도킹 스키마 마이그레이션 / Misses React 렌더링, DOM 포인터 드래그 이벤트, Electron IPC 직렬화.
  3. **`AuxiliaryWindowManager` + 동기화 브리지 심 (Electron 보조 창·IPC 심)**: Catches 에디터 탭·오실로스코프 Pop-out 생명주기(중복 분리 방지, 보조 창 닫기 시 메인 자동 복귀, 메인 종료 시 일괄 종료) 및 메인↔보조 창 상태(코드 편집·파형 프레임·스냅샷 커서) 동기화 / Misses OS 멀티모니터 드래그 아웃 커서 좌표 및 실제 `BrowserWindow` 컴포지터 동작(Electron 빌드·스모크로 보완).
- **참고할 기존 테스트 패턴 (Prior Art)**: `WorkbenchShell`, `WorkspacePersistence`, `MultiFileEditorAndTearOff`, `OscilloscopeWorkflow`, `DatasheetAndBriefing`, `windowChrome` 테스트 스위트.

## Out of Scope (범위 제외 사항)

- `2. Build Pipeline` 및 `3. Tech Tree & Cert`의 위치·진입 동선 변경 (현행 상단 HUD 유지, 추후 별도 검토)
- `titleBarStyle: 'hidden'` 기반 상단 통합 커스텀 타이틀바 및 애플리케이션 메뉴 바 도입
- 라이트 테마 추가 및 다크/라이트 테마 전환 기능
- 에디터 3개 이상 무제한 중첩 분할 트리(상하+좌우 복합 분할)

## Further Notes (기타 참고사항)

- `src/renderer/workbench/` UI 변경 시 `GEMINI.md` 규칙에 따라 `docs/ui-glossary.md`의 레이아웃 맵, 영역별 용어 표, 인터랙션 사전을 함께 최신화해야 한다.
- Electron 보조 창 IPC 채널은 `ipcContract`에 명시적 스키마로 정의하며, 렌더러에서 Node/파일시스템 직접 접근을 허용하지 않는 기존 보안 경계를 유지한다.
