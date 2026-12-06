# Spec: 에디터 상단 바 단순화 및 탭 드래그 앤 드롭 분할·새 창 분리 개선

## Problem Statement (문제 정의)

1. **에디터 상단 바(Tab Bar) 공간 협소 및 기능 중복**: 에디터 상단 바 우측에 `↗ 새 창으로 분리`, `Split`, `Build`, `.i Preview`, `Flash/SRAM` 메모리 배지가 몰려 있어 여러 파일이나 `Reference Manual` 문서를 열었을 때 탭 영역이 좁아집니다. 또한 `.i Preview`는 `진단·디버그 드로어 (DiagnosticsDrawer)` 탭으로, `Flash/SRAM`은 `하단 상태바 (Status Bar)`로, 빌드는 `Testbed`의 `Sandbox Run`·`Verify` 자동 빌드 및 `Build Pipeline`의 `Build Now`로 이미 제공되어 상단 바 버튼과 역할이 중복됩니다.
2. **직관적인 드래그 앤 드롭 에디터 분할 부재**: 현재 에디터 좌·우 2패인 분할은 `Split` 버튼 클릭에 의존하고 있어, 단일 패인 상태에서 탭을 에디터 본문 좌·우 가장자리로 드래그해 즉시 2패인 분할을 생성할 수 없습니다.
3. **최대화 창에서의 탭 드래그 아웃 분리 한계 및 피드백 부족**: 탭을 창 밖으로 끌어 `보조 창 뷰 (AuxiliaryWindowView)`로 분리할 때 시각적 안내 피드백이 없으며, 특히 Windows에서 앱 창이 최대화된 상태에서는 마우스 커서가 뷰포트 바깥으로 나가기 어려워 드래그 아웃 분리가 원활히 동작하지 않습니다.

## Solution (해결 방안)

1. **에디터 상단 바의 탭 전용 바 단순화**:
   - 에디터 상단 바 우측 액션 영역(`↗ 새 창으로 분리`, `Split`, `Build`, `.i Preview`, `Flash/SRAM` 메모리 배지)을 전부 제거하여 탭 목록과 탭 닫기 동작만 남깁니다.
   - 별도 빌드 버튼이나 단축키를 추가하지 않고 `Sandbox Run`·`Verify` 시 자동 빌드(+ Stage `2-2` 이후 `Build Pipeline`의 `Build Now`) 흐름으로 통일합니다.
   - `DiagnosticsDrawer`의 `.i Preview` 탭·`↗ 새 창으로 분리`·`◫ Split Watch`, `Status Bar`의 `Flash/SRAM` 배지, Stage `0-1` 스포트라이트 워크스루의 `[◫ 코드와 나란히 보기]` 토글은 그대로 유지합니다.
2. **VS Code 방식 탭 드래그 앤 드롭 좌·우 분할(Split) 도입**:
   - 단일 패인에서 탭을 드래그해 에디터 본문의 좌·우 가장자리(각 약 25~30%)에 진입하면 반투명 분할 프리뷰 오버레이를 표시하고, 드롭 시 해당 방향에 2패인 분할을 생성합니다.
   - 열린 탭이 2개 이상이면 방향에 따라 이동 분할을 수행하고, 1개뿐일 때는 같은 탭을 양쪽 패인에 여는 복제 분할을 허용합니다. 이미 2패인인 상태에서는 다른 패인의 탭 바 또는 에디터 본문 드롭 시 해당 패인으로 탭을 이동합니다.
3. **탭 우클릭 메뉴 보강 및 드래그 아웃 분리 UX 개선**:
   - 탭 우클릭 컨텍스트 메뉴에 `↗ 새 창으로 분리`와 `◫ 오른쪽으로 분할`을 보조 수단으로 함께 제공합니다.
   - 탭 드래그 중 창 밖 또는 `상단 HUD 바 (Top HUD)` / 창 경계 근처 영역으로 벗어나면 `↗ 놓으면 새 창으로 분리` 안내 배지를 표시하고, 최대화 창에서도 상단·경계 드롭 시 보조 창 분리가 트리거되도록 보강합니다.

## User Stories (사용자 스토리)

1. As a player, I want the editor Tab Bar to show only tabs without action buttons or memory badges, so that I have maximum horizontal space to read and switch between open firmware files and Reference Manual tabs.
2. As a player, I want `Sandbox Run` and `Verify` (along with `Build Now` in Build Pipeline from Stage 2-2) to handle building without a separate Build button in the Tab Bar, so that the toolbar stays uncluttered while my workflow remains seamless.
3. As a player, I want to drag a tab to the left or right edge of the editor body in single-pane mode and see a translucent split preview before dropping, so that I can intuitively create a side-by-side 2-pane layout.
4. As a player, I want dragging my only open tab to a split edge to open it in both panes, and dragging one of multiple tabs to move it into the target left or right pane, so that split behavior matches my expectations in both cases.
5. As a player, I want to drop a tab onto the other pane's body (not just its tab bar) in 2-pane mode to move it across panes, so that cross-pane rearrangement feels effortless.
6. As a player, I want both `↗ 새 창으로 분리` and `◫ 오른쪽으로 분할` available in the tab right-click context menu, so that I still have accessible menu actions alongside drag-and-drop.
7. As a player, I want to see an `↗ 놓으면 새 창으로 분리` indicator badge when dragging a tab outside the window or onto the Top HUD / window boundary, and have dropping there pop it out even when the window is maximized on Windows, so that auxiliary window pop-out is discoverable and reliable.

## Implementation Decisions (구현 결정사항)

- **에디터 상단 바 단순화 (`PaneWorkspace`)**:
  - 에디터 상단 바 우측 액션 컨테이너(메모리 배지, `↗ 새 창으로 분리`, `Split`, `.i Preview`, `Build` 버튼)를 제거합니다.
  - 하단 패널(`DiagnosticsDrawer`), `Status Bar`, Stage `0-1` `SpotlightOverlay`의 분할 토글은 변경하지 않습니다.
- **방향성 드롭 분할 상태 전이 (`DockedWorkbenchLayout`)**:
  - 단일 패인에서 방향(`left` | `right`)을 지정한 드롭 분할 순수 함수를 추가합니다.
  - 열린 탭이 1개인 경우: 동일 탭을 `primary`와 `secondary` 양쪽에 열어 복제 분할하고 드롭 방향 패인을 활성 패인으로 설정합니다.
  - 열린 탭이 2개 이상인 경우: `right` 드롭 시 드래그한 탭을 `secondary`로 이동하고 나머지 탭은 `primary`에 유지합니다. `left` 드롭 시 드래그한 탭을 `primary`에 단독 배치하고 나머지 탭을 `secondary`로 이동합니다.
  - 기존 2패인 불변식(빈 `secondary` 자동 축소, 빈 `primary` 시 `secondary` 승격, 패인 내 중복 탭 방지)을 그대로 유지합니다.
- **에디터 본문 드롭 존 및 프리뷰 오버레이 (`PaneWorkspace`)**:
  - 단일 패인에서 탭 드래그 중 에디터 본문 좌측/우측 가장자리(각 약 25~30%)에 포인터가 진입하면 반투명 분할 프리뷰 오버레이를 렌더링하고, 드롭 시 방향성 분할을 실행합니다.
  - 이미 2패인인 상태에서 다른 패인의 에디터 본문에 드롭하면 해당 패인으로 탭을 이동합니다(동일 패인 내 본문 드롭은 무시).
- **탭 우클릭 컨텍스트 메뉴 (`PaneWorkspace`)**:
  - 기존 `↗ 새 창으로 분리` 항목 아래에 `◫ 오른쪽으로 분할` 항목을 추가합니다.
- **드래그 아웃 새 창 분리 피드백 및 최대화 창 경계 보강 (`PaneWorkspace`, `WorkbenchShell`)**:
  - 탭 드래그 중 포인터가 뷰포트 바깥, `상단 HUD 바 (Top HUD)` 영역, 또는 창 좌·우·하단 경계 임계 영역에 진입하면 `↗ 놓으면 새 창으로 분리` 안내 배지를 표시합니다.
  - 에디터 내부 탭 바·분할 드롭 존·패인 본문 드롭이 처리된 경우에는 새 창 분리를 실행하지 않으며, 위 분리 영역에서 드롭(`dragend` 또는 경계 드롭)된 경우에만 `onPopOutTab`을 호출합니다.
- **UI 용어 사전 동기화**:
  - UI 변경이 완료되는 작업 내에서 UI 용어 사전 문서(`docs/ui-glossary.md`)의 에디터 상단 바 및 인터랙션 설명을 최신화합니다.

## Testing Decisions (테스트 결정사항)

- **검증 기준**: 내부 구현 세부사항이 아니라 레이아웃 상태 전이 불변식과 사용자 관점의 DOM·드래그 앤 드롭·컨텍스트 메뉴·보조 창 연동 동작을 검증합니다.
- **사전 합의된 테스트 심(Pre-agreed Seams)**:
  1. **레이아웃 상태 전이 공개 함수 (`DockedWorkbenchLayout` — 방향성 드롭 분할, 패인 이동, 2패인 불변식)**:
     - Catches: 단일 탭 복제 분할, 다중 탭 좌·우 방향성 이동 분할, 빈 패인 축소·승격 불변식 위반, 중복 탭 방지 회귀.
     - Misses: 실제 브라우저/Electron `DragEvent` 좌표 계산 및 CSS 프리뷰 렌더링.
  2. **에디터 워크스페이스 공개 상호작용 (`PaneWorkspace`, Testing Library + jsdom)**:
     - Catches: 탭 바 액션 영역 제거, 좌·우 가장자리 드래그 프리뷰 표시 및 드롭 분할, 2패인 본문 드롭 이동, 우클릭 메뉴(`↗ 새 창으로 분리`·`◫ 오른쪽으로 분할`), 창 밖·상단 경계 드래그 안내 배지 및 `onPopOutTab` 트리거.
     - Misses: 실제 CSS 시각 레이아웃 및 OS 네이티브 드래그 고스트 이미지.
  3. **워크벤치 통합 상호작용 (`WorkbenchShell` & `AuxiliaryWindowPopout`, Testing Library + jsdom)**:
     - Catches: `Build`/`.i Preview`/메모리 배지 제거 후에도 `Sandbox Run`/`Verify` 자동 빌드·하단 패널·상태바·스포트라이트 분할 토글 유지 여부, 탭 분리 액션의 보조 창 IPC 연동 회귀.
     - Misses: 실제 Electron 멀티 창 포커스 전환 및 Windows 최대화 창에서의 OS 커서 클램핑 물리 동작.
- **참고할 기존 테스트 패턴(Prior art)**: 기존 `DockedWorkbenchLayout`, `PaneWorkspace`, `AuxiliaryWindowPopout`, `WorkbenchShell` 테스트 스위트.

## Out of Scope (범위 제외 사항)

- `진단·디버그 드로어 (DiagnosticsDrawer)`의 `↗ 새 창으로 분리`, `◫ Split Watch`, `.i Preview` 탭 변경
- `하단 상태바 (Status Bar)`의 `Flash/SRAM` 메모리 사용량 표시 변경
- Stage `0-1` `스포트라이트 워크스루 (SpotlightOverlay)`의 `[◫ 코드와 나란히 보기]` 토글 제거
- 상·하(수직) 에디터 분할 또는 3패인 이상 다중 패인 분할
- 별도의 빌드 전용 키보드 단축키 추가

## Further Notes (기타 참고사항)

- Electron 데스크톱 전용 구조(ADR-0007) 및 도킹 워크벤치 + 보조 분리 창 아키텍처(ADR-0008)를 준수합니다.
