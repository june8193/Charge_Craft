# Charge Craft UI 용어 사전 (`docs/ui-glossary.md`)

Charge Craft의 UI 영역, 플로팅 창, 오버레이, 내부 컨트롤 및 인터랙션 상태에 대한 표준 용어 사전입니다.
AI에게 UI 수정·개선 작업을 지시할 때 아래 **대표 용어**를 사용하면 정확한 컴포넌트와 영역을 모호함 없이 지정할 수 있습니다.
도메인 핵심 개념은 루트 [`GLOSSARY.md`](../GLOSSARY.md)를 참고하세요.

---

## 1. 화면 전체 ASCII 레이아웃 맵

```text
+---------------------------------------------------------------------------------------------------+
| 상단 HUD 바 (Top HUD)                                                                              |
| 좌: [1. Lab & Code]  [2. Build Pipeline]  [3. Tech Tree & Cert]                                   |
| 우: [Ch N Certified]  [회귀 경고 / Ch N 회귀: 통과]                                               |
+---------------------------------------------------------------------------------------------------+
| 배경 레이어: 테스트베드 스테이지 (TestbedStage — 100% 풀스크린 무대)                                 |
|                                                                                                   |
|  +-------------------------------------------+   +---------------------------------------------+  |
|  | 메인 플로팅 에디터 (FloatingEditor)         |   | 테스트베드 플로팅 창 (Testbed Window)        |  |
|  | [타이틀바: _ | □/❐]                       |   | - 테스트베드 헤더 / 클럭 표시부              |  |
|  | +--------+------------------------------+ |   | - 샌드박스 실행 컨트롤 바 (Run/Pause/Reset/ |  |
|  | | 파일   | 에디터 탭 바 (Tear-off/Build) | |   |   Verify/Speed)                             |  |
|  | | 트리   |------------------------------| |   | - 하드웨어 LED·입출력 카드 (STATUS/FAULT/   |  |
|  | | 사이드 | 디버그 툴바 (Continue/Step)  | |   |   COIL/AUX)                                 |  |
|  | | 바     |------------------------------| |   | - 아날로그 전압 프리셋 (CP/PP, 1-4~)        |  |
|  | |        | 코드 에디터 본문 (CodeMirror) | |   | - EVSE 상태·결함 주입 패널 (Ch 4~)          |  |
|  | |        |------------------------------| |   +---------------------------------------------+  |
|  | |        | 진단·디버그 드로어           | |                                                    |
|  | |        | (Diag/Raw/.i/Watch/UART0)    | |   +---------------------------------------------+  |
|  | +--------+------------------------------+ |   | 미션 브리핑 플로팅 창 (MissionBriefingPanel) |  |
|  +-------------------------------------------+   | (Lab 모드 전용: 목표·제약·체크리스트·힌트)      |  |
|                                                  +---------------------------------------------+  |
|  +-----------------------------------+   +-----------------------------------------------------+  |
|  | 보조 플로팅 에디터                 |   | 플로팅 문서 & 도움말 (FloatingDatasheet)             |  |
|  | (FloatingSecondaryEditor)         |   | - 매뉴얼 툴바 (4탭 + 통합 검색) / 목차 (TOC) / 본문 뷰|  |
|  | - Tear-off 시 표시                |   +-----------------------------------------------------+  |
|  +-----------------------------------+                                                            |
|                                                                                                   |
|  +---------------------------------------------------------------------------------------------+  |
|  | 플로팅 오실로스코프 (FloatingOscilloscope, 1-2 해금, Snap Bottom 지원)                       |  |
|  | [스냅샷 커서 배너]  채널 라벨 목록  |  파형 캔버스 · 시간축 (60Hz Peak-Preserving)              |  |
|  +---------------------------------------------------------------------------------------------+  |
+---------------------------------------------------------------------------------------------------+
| 좌측 하단: 하단 도구 런처 바 (Tool Launcher Bar)                                                   |
| [Main Editor] [Testbed] [Secondary Editor] [Oscilloscope / 🔒 Oscilloscope] [Docs & Help] [Briefing]|
+---------------------------------------------------------------------------------------------------+

[모드 전환 시 풀스크린 오버레이]
- [2. Build Pipeline] 선택 → 빌드 파이프라인 오버레이 (BuildPipelineOverlay)
- [3. Tech Tree & Cert] 선택 → 테크 트리 오버레이 (TechTreeOverlay)
```

---

## 2. 영역·창별 UI 용어 표

### 공통 셸 · 프레임 (Workbench Shell & Window Chrome)

| 대표 용어 | 화면 라벨 | 코드 파일 · 컴포넌트 | 역할 · 설명 |
| --- | --- | --- | --- |
| **워크벤치 루트 (WorkbenchShell)** | — | `src/renderer/workbench/WorkbenchShell.tsx` | 전체 화면 레이아웃, 창 상태, 빌드·시뮬레이션·모드 전환을 총괄하는 최상위 컨테이너 |
| **상단 HUD 바 (Top HUD)** | `[1. Lab & Code]`, `[2. Build Pipeline]`, `[3. Tech Tree & Cert]` | `WorkbenchShell.tsx` (`.cc-top-hud`) | 좌측 모드 전환 네비게이션과 우측 배지를 담는 상단 헤더 바 |
| **챕터 인증 배지** | `Ch 1~4 Certified`, `Final EVSE Certified` | `WorkbenchShell.tsx` (`.cc-hud-badge.is-cert`) | 챕터 인증(`ch1-cert` ~ `ch5-cert`) 통과 시 상단 HUD 우측에 표시되는 인증 배지 |
| **회귀 상태 배지** | `회귀 경고: ...` / `Ch N 회귀: 통과` | `WorkbenchShell.tsx` (`.cc-hud-badge`) | 누적 스테이지 회귀 발생 여부 표시 및 클릭 시 테크 트리 오버레이로 이동 |
| **하단 도구 런처 바 (Tool Launcher Bar)** | `Main Editor`, `Testbed`, `Secondary Editor`, `Oscilloscope`, `Docs & Help`, `Briefing` | `WorkbenchShell.tsx` (`.cc-launcher-bar`), `toggleLauncherWindowFocusFirst` | 좌측 하단 고정 바. 6개 플로팅 창 모두 포커스 우선(Focus-first) 규칙으로 동작해 닫힘/최소화 상태는 열고 최상단 포커스, 가려진 창은 최상단 포커스, 이미 최상단인 창만 최소화함 (`1-1`에서는 `🔒 Oscilloscope`) |
| **플로팅 창 프레임 (FloatingWindowFrame)** | 창별 타이틀바, `_`, `□`/`❐`, 선택적 `×` | `src/renderer/workbench/FloatingWindowFrame.tsx` | 6개 플로팅 창(`Main Editor`, `Secondary Editor`, `Docs & Help`, `Oscilloscope`, `Testbed`, `Briefing`)에 드래그 이동, 3방향 드래그 모서리 스냅·언스냅, 더블클릭 최대화, 최소화/복원, 포커스, 선택적 닫기(`×`)·추가 액션 슬롯을 제공하는 공용 창 프레임 |
| **스냅 고스트 프리뷰 (Snap Ghost Preview)** | — | `WorkbenchShell.tsx` (`.cc-snap-ghost-preview`) | 플로팅 창 타이틀바를 화면 좌·우·상단 스냅 존으로 드래그할 때 배치될 영역을 미리 보여주는 반투명 프리뷰 오버레이 |
| **중앙 분할선 (Split Divider)** | — | `WorkbenchShell.tsx` (`.cc-split-divider`) | 열려 있고 최소화되지 않은 좌측(`left`) 스냅 창과 우측(`right`) 스냅 창이 동시에 존재할 때 두 창 경계에 표시되는 드래그 가능한 수직 분할선 |
| **8방향 리사이즈 핸들 (ResizeHandles)** | — | `src/renderer/workbench/ResizeHandles.tsx` | 최대화되지 않은 플로팅 창의 상하좌우 및 4개 모서리(`n/s/e/w/ne/nw/se/sw`) 크기 조절 핸들 |

### 테스트베드 영역 (`TestbedStage`)

| 대표 용어 | 화면 라벨 | 코드 파일 · 컴포넌트 | 역할 · 설명 |
| --- | --- | --- | --- |
| **테스트베드 스테이지 (TestbedStage)** | — | `src/renderer/workbench/TestbedStage.tsx` (`.cc-testbed-stage`) | 워크벤치 배경 전체(100%)를 차지하는 시뮬레이션 무대 컨테이너 |
| **테스트베드 플로팅 창 (Testbed Window)** | `Testbed — Stage {id}` | `TestbedStage.tsx` (`FloatingWindowFrame`) | 테스트베드 보드 본문을 담는 플로팅 창 |
| **테스트베드 헤더 / 클럭 표시부** | `TESTBED // STAGE {id}`, `IDLE`/`RUNNING`/`PAUSED`, `10 MHz · ... ms (... cyc)` | `TestbedStage.tsx` (`.cc-testbed-header`) | 현재 스테이지, 가상 MCU 실행 상태, 경과 시간(ms) 및 누적 사이클 표시 |
| **샌드박스 실행 컨트롤 바** | `Sandbox Run`, `Pause`, `Reset`, `Verify`, `Speed` (`1x`~) | `TestbedStage.tsx` (`.cc-sandbox-controls`) | 가상 MCU 자유 실행·일시정지·초기화, 스테이지 검증(`Verify`), 배속 조절 컨트롤 |
| **하드웨어 LED · 입출력 카드** | `STATUS LED (Pin 1)`, `FAULT LED (Pin 2)`, `CONTACTOR COIL (Pin 0)`, `AUX INPUT (Pin 8)` | `TestbedStage.tsx` (`.cc-testbed-leds`) | GPIO 출력 상태 시각화 카드 및 `AUX INPUT` 수동 `ON/OFF` 토글 버튼 |
| **아날로그 전압 프리셋 패널** | `CP VOLTAGE (CH0)`, `PP VOLTAGE (CH1)` | `TestbedStage.tsx` (`VoltagePresetGroup`) | ADC0 채널별 전압 프리셋 버튼 및 현재 mV 수치 표시 (스테이지 `1-4` 이후 표시) |
| **EVSE 상태 배지 · 결함 주입 패널** | `EVSE CP / PP STATE`, `D1 Diode Short`, `Inject CP Glitch`, `RCD Trip`, `Relay Weld`, `Overcurrent`, `Over-Temp` | `TestbedStage.tsx` (`testbed-evse-controls`) | IEC 61851-1 CP/PP 상태·PWM 듀티 배지 및 하드웨어 결함 주입 토글/버튼 (Ch 4 이후 표시) |

### 메인 · 보조 에디터 영역 (`FloatingEditor`, `FloatingSecondaryEditor`, `DiagnosticsDrawer`)

| 대표 용어 | 화면 라벨 | 코드 파일 · 컴포넌트 | 역할 · 설명 |
| --- | --- | --- | --- |
| **메인 플로팅 에디터 (FloatingEditor)** | `Main Editor — Charge Craft`, `_`, `□`/`❐` | `src/renderer/workbench/FloatingEditor.tsx` (`FloatingWindowFrame`) | 주 코드 편집 창. 파일 트리, 탭 바, 디버그 툴바, 에디터, 하단 드로어를 포함 |
| **워크스페이스 파일 트리 사이드바 (Sidebar / File Tree)** | `▾ WORKSPACE`, `src/`, `include/`, `+ New File`, `✎`, `🗑`, `🔒 Makefile` | `FloatingEditor.tsx` (`.cc-sidebar`) | VFS 프로젝트 파일 탐색·생성·이름변경·삭제 및 Ch 4 이전 잠금 슬롯 표시 영역 |
| **에디터 탭 바 (Tab Bar)** | 활성 파일명, `Tear-off`, `Flash ... / SRAM ...`, `.i Preview`, `Build` | `FloatingEditor.tsx` (`.cc-tab-bar`) | 현재 열린 파일 표시, 보조 에디터 분리(`Tear-off`), 메모리 사용량 배지, 전처리 미리보기, 빌드 실행 |
| **디버그 툴바 (Debug Toolbar)** | `Continue`, `Step Over`, `Step Into`, `Inst Step (1 cyc)` | `FloatingEditor.tsx` (`.cc-debug-toolbar`) | 시뮬레이션 일시정지(`paused`) 상태에서 소스·명령어 단위 단계 실행을 제어하는 툴바 |
| **코드 에디터 본문 (CodeMirrorEditor)** | — | `src/renderer/workbench/CodeMirrorEditor.tsx` | C/Makefile 구문 강조, 브레이크포인트 거터(`●`), 실행 줄 하이라이트, 심볼→매뉴얼 이동 제공 |
| **진단·디버그 드로어 (DiagnosticsDrawer)** | `Auto-Error / Diag (N)`, `Raw Log`, `.i Preview`, `Watch & MMIO`, `UART0` / `🔒 UART0` | `src/renderer/workbench/DiagnosticsDrawer.tsx` | 에디터 하단 접이식 5탭 드로어 |
| **진단 카드 탭** | `Auto-Error / Diag (N)`, `Datasheet: ...`, `⚡ Quick Fix` | `DiagnosticsDrawer.tsx` (`activeTab === 'diag'`) | 빌드/런타임 에러 카드 목록. 클릭 시 해당 파일·줄로 이동하고 인라인 용어 강조(툴팁·팝오버)·매뉴얼 링크·Quick Fix 제공 |
| **원본 빌드 로그 탭** | `Raw Log` | `DiagnosticsDrawer.tsx` (`activeTab === 'raw'`) | 컴파일러·링커의 원본 텍스트 출력 로그 뷰 |
| **전처리 미리보기 탭** | `.i Preview` | `DiagnosticsDrawer.tsx` (`activeTab === 'preprocessed'`) | 마지막 성공 빌드의 전처리(`.i`) 결과 코드 뷰 |
| **워치 · MMIO 패널 (DebugWatchPanel)** | `Watch & MMIO`, `32-bit MMIO (SYS / GPIO / IRQ_CTRL)`, `Global Variables (.symtab)` | `src/renderer/workbench/DebugWatchPanel.tsx` | 현재(또는 스냅샷 커서) 시점의 PC, MMIO 레지스터·비트필드, `.symtab` 전역변수(`uint`/`int`/`hex` 순환) 표시 |
| **UART 시리얼 모니터 탭** | `UART0` (`UART0 Serial Console`), `Clear` | `DiagnosticsDrawer.tsx` (`activeTab === 'uart0'`) | 가상 MCU `UART0` 송신 텍스트 출력 뷰 (스테이지 `1-3` 클리어 시 해금) |
| **보조 플로팅 에디터 (FloatingSecondaryEditor)** | `Secondary Editor — {path}`, `_`, `□`/`❐`, `×` | `src/renderer/workbench/FloatingSecondaryEditor.tsx` (`FloatingWindowFrame`) | `Tear-off`로 분리된 보조 코드 창. 상단 드롭다운으로 헤더/소스 파일을 나란히 열람·편집 |

### 플로팅 오실로스코프 (`FloatingOscilloscope`)

| 대표 용어 | 화면 라벨 | 코드 파일 · 컴포넌트 | 역할 · 설명 |
| --- | --- | --- | --- |
| **플로팅 오실로스코프 (FloatingOscilloscope)** | `Oscilloscope · 60Hz Peak-Preserving`, `Snap Bottom`/`Unsnap`, `_`, `□`/`❐`, `×` | `src/renderer/workbench/FloatingOscilloscope.tsx` (`FloatingWindowFrame`) | 60Hz 피크 보존 디지털·아날로그 파형 뷰어 (스테이지 `1-2` 해금, 하단 스냅 지원) |
| **스냅샷 커서 배너** | `Read-Only Snapshot @ ... cyc · PC ...`, `Live Head` | `FloatingOscilloscope.tsx` (`.cc-scope-cursor-banner`) | 파형 클릭으로 과거 시점을 검사 중일 때 표시되는 읽기 전용 상태 배너 및 실시간 복귀 버튼 |
| **채널 라벨 목록** | `CONTACTOR_COIL`, `STATUS_LED`, `FAULT_LED`, `CONTACTOR_AUX`, `UART_TX`, `CP_VOLT`, `PP_VOLT` | `FloatingOscilloscope.tsx` (`.cc-scope-channels`) | 해금된 디지털·아날로그 채널명 및 미해금 채널(`🔒 ...`) 안내 목록 |
| **파형 캔버스 · 시간축** | `{minCycle} cyc` ~ `{maxCycle} cyc` | `FloatingOscilloscope.tsx` (`.cc-scope-canvas-wrap`) | 펄스/전압 파형 렌더링 영역. 정지 상태에서 클릭 시 해당 사이클의 스냅샷 커서 선택 |

### 플로팅 문서 & 도움말 (`FloatingDatasheet`)

| 대표 용어 | 화면 라벨 | 코드 파일 · 컴포넌트 | 역할 · 설명 |
| --- | --- | --- | --- |
| **플로팅 문서 & 도움말 (FloatingDatasheet)** | `Docs & Reference Manual` | `src/renderer/workbench/FloatingDatasheet.tsx` | 인게임 통합 레퍼런스 매뉴얼 및 기초 개념 도움말 창 |
| **매뉴얼 툴바** | `Virtual MCU Datasheet`, `IEC 61851-1 & Testbed Spec`, `C & Build Guide`, `Concepts & Help`, 통합 검색 입력창 | `FloatingDatasheet.tsx` (`.cc-ds-toolbar`) | 4개 매뉴얼·개념 탭 전환 및 4탭 통합 키워드·레지스터 검색 필터 |
| **매뉴얼 목차 사이드바 (TOC)** | `현재 스테이지 핵심` / `전체` 필터(`Concepts & Help` 탭), 섹션·용어 목록 (잠금 항목 포함) | `FloatingDatasheet.tsx` (`.cc-ds-toc`) | 현재 탭 또는 4탭 통합 검색 결과의 섹션·용어 목차 리스트 |
| **매뉴얼 본문 뷰 (SectionDetailView)** | 설명, 코드 예제, 메모리 맵, 레지스터 카드 (`Live: 0x...`) | `FloatingDatasheet.tsx` (`.cc-ds-content`) | 기술 문서 본문 및 실시간 MMIO 레지스터/비트필드 값 표시 뷰 |
| **개념 상세 카드 (ConceptDetailView)** | `한 줄 요약`, `쉬운 비유`, `Charge Craft에서는?`, `간단 예시`, `관련 기술 문서 열기` | `FloatingDatasheet.tsx` (`.cc-concept-card`) | `Concepts & Help` 탭의 5-섹션 용어 설명 카드 및 관련 기술 문서 딥링크 |

### 미션 브리핑 플로팅 창 (`MissionBriefingPanel`)

| 대표 용어 | 화면 라벨 | 코드 파일 · 컴포넌트 | 역할 · 설명 |
| --- | --- | --- | --- |
| **미션 브리핑 플로팅 창 (MissionBriefingPanel)** | `Stage Briefing — {title}`, `ACTIVE`/`CLEARED`, `_`, `□`/`❐`, `이 스테이지 핵심 용어 보기` | `src/renderer/workbench/MissionBriefingPanel.tsx` (`FloatingWindowFrame`) | `Lab & Code` 모드에서 현재 스테이지 목표·제약 조건·체크리스트·힌트·스테이지 핵심 용어 바로가기를 표시하는 드래그·리사이즈 가능 플로팅 창 |
| **미션 목표 · 제약 조건** | `미션 목표`, `제약 조건` | `MissionBriefingPanel.tsx` (`.cc-briefing-goal-box`, `.cc-briefing-constraints`) | 스테이지 배경 설명, 핵심 목표 강조 박스 및 구현 제약 조건 목록 |
| **미션 체크리스트 · 함수 스텁 복사** | `미션 체크리스트`, `함수 스텁 복사` / `✓ 스텁 복사됨!` | `MissionBriefingPanel.tsx` | 스테이지 달성 항목 카드 목록과 함수 시그니처 스텁 클립보드 복사 버튼 |
| **힌트 (개별 토글)** | `힌트`, `힌트 1단계`~`3단계`, `접기 ▴`, `모두 접기`, `해당 매뉴얼 열기` | `MissionBriefingPanel.tsx` (`.cc-hint-actions`) | 단계별 힌트 카드를 독립적으로 열고 재클릭으로 접는 컨트롤 및 관련 데이터시트 섹션 바로가기 버튼 |

### 전체 화면 모드 오버레이 (`BuildPipelineOverlay`, `TechTreeOverlay`)

| 대표 용어 | 화면 라벨 | 코드 파일 · 컴포넌트 | 역할 · 설명 |
| --- | --- | --- | --- |
| **빌드 파이프라인 오버레이 (BuildPipelineOverlay)** | `[2. Build Pipeline]`, `Build Now`, `Lab & Code로 돌아가기`, `Makefile SSOT` | `src/renderer/workbench/BuildPipelineOverlay.tsx` | 스테이지 `2-2` 이후 해금되는 전처리→컴파일→링킹 시각화·설정 오버레이 |
| **컴파일 타겟 카드** | `1. Compile Targets (.c → .o)` | `BuildPipelineOverlay.tsx` | 컴파일 대상 `.c` 소스 체크박스 목록 (Ch 4에서는 읽기 전용) |
| **컴파일러 플래그 카드** | `2. Compiler Flags`, `-Wall`, `-O2`, `Include Paths (-I)`, `Macro Defines (-D)` | `BuildPipelineOverlay.tsx` | 경고/최적화 옵션 및 `-I`/`-D` 태그 에디터 |
| **링크 타겟 카드** | `3. Link Targets (.o → .elf)` | `BuildPipelineOverlay.tsx` | 최종 `.elf`에 링크할 `.o` 오브젝트 선택 목록 |
| **아티팩트 파이프라인 노드** | `4. Artifact Pipeline Nodes (.i / .o / .elf)`, `Rebuilt`/`Cached` | `BuildPipelineOverlay.tsx` (`.cc-pipeline-nodes`) | `.c → .i → .o → .elf` 흐름 버튼 및 증분 빌드 상태 배지 |
| **아티팩트 인스펙터 패널** | `.i Preprocessed Inspector`, `.o Symbol Table`, `.elf Memory Map` | `BuildPipelineOverlay.tsx` (`artifact-inspector-panel`) | 선택한 `.i` 코드, `.o` 심볼 테이블(`T/U/t`), `.elf` Flash/SRAM 섹션 맵 표시 |
| **Makefile 미리보기 / SSOT 카드** | `5. Active Makefile (SSOT)` / `5. Read-Only Makefile Preview` | `BuildPipelineOverlay.tsx` (`build-makefile-preview`) | 생성된 Makefile 또는 Ch 4 활성 Makefile 내용 표시 카드 |
| **테크 트리 오버레이 (TechTreeOverlay)** | `Abstraction Ladder — 5-Chapter Tech Tree & Certification`, `.zip 백업 내보내기`/`가져오기`, `Lab & Code로 돌아가기` | `src/renderer/workbench/TechTreeOverlay.tsx` | 5개 챕터 진행도, 수직 PCB 의존성 트리, 스테이지 선택/이동, 마일스톤 스냅샷 및 백업을 관리하는 전체 화면 오버레이 |
| **테크 트리 툴바 · 조작 안내** | `CH 1`~`CH 5`, `이동: 휠 스크롤 / 빈 공간 드래그 \| 줌: Ctrl + 휠 또는 좌측 하단 버튼 \| 열기: 더블클릭` | `TechTreeOverlay.tsx` (`.cc-tech-toolbar`) | 챕터별 퀵 점프 버튼(`cleared/total`)과 트리 이동·줌·열기 조작 안내 바 |
| **수직 PCB 테크 트리 캔버스** | `CLEARED`, `CERTIFIED · 인증 완료`, `ACTIVE`, `회귀 경고`, `LOCKED`, `⭐ BONUS`, `CERT GATE`, `NOW` | `TechTreeOverlay.tsx`, `techTreeLayout.ts` (`.cc-tech-viewport`) | 3열 스파인 구조의 챕터 존 밴드, PCB 직각선 SVG 의존성 엣지(호버 시 경로 하이라이트), 휠 스크롤/`Ctrl+휠` 줌·드래그 패닝·좌측 하단 줌 바(`폭 맞춤`, `현재 스테이지`) |
| **노드 인스펙터 패널** | `학습 목표 / 요약`, `해금 조건 (Milestone)`, `선행 노드 (Requires)`, `후속 해금 노드 (Unlocks)`, `이 스테이지로 이동` | `TechTreeOverlay.tsx` (`.cc-tech-inspector`) | 단일 클릭으로 선택한 노드의 상세 정보, 선행/후속 노드 이동 칩, 스테이지 진입 CTA를 표시하는 우측 패널 |
| **마일스톤 스냅샷 스트립** | `Chapter Certification 마일스톤 스냅샷`, `전체 파일 복원`, `이 파일 복원`, `접기 ✕` | `TechTreeOverlay.tsx` (`.cc-snapshots-panel`) | 하단 상시 표시 슬림 바. 스냅샷 클릭 시 파일별 Diff 뷰어 및 복원 컨트롤이 펼쳐짐 |

---

## 3. UI 인터랙션 · 상태 용어 사전

| 대표 용어 | 설명 | 관련 코드 · 상태 키 |
| --- | --- | --- |
| **3방향 드래그 스냅 · 고스트 프리뷰 (3-Way Edge Snap & Ghost Preview)** | 타이틀바를 화면 좌측 끝·우측 끝·상단 HUD 아래 상단 끝으로 드래그하면 반투명 `스냅 고스트 프리뷰`가 표시되고, 드롭 시 좌 50%·우 50%·최대화 영역으로 스냅되며 이전 크기를 `restoreBounds`에 저장함. 스냅·최대화된 창을 다시 드래그해 떼어내면 `restoreBounds` 크기로 복원됨 | `snapEdge`, `restoreBounds`, `detectSnapTarget`, `applyWindowSnap`, `unsnapWindowForDrag` |
| **중앙 분할선 비율 조절 (Split Divider Resize)** | 좌측(`left`) 스냅 창과 우측(`right`) 스냅 창이 동시에 열려(비최소화) 있을 때 경계에 표시되는 `중앙 분할선`을 드래그해 `splitRatio`를 `30:70`~`70:30`(`0.3`~`0.7`) 범위에서 조절하고 양쪽 스냅 창 크기와 좌표를 즉시 동기화함. 한쪽 창이 닫히거나 최소화·언스냅·개별 리사이즈되면 분할선이 즉시 사라짐 | `splitRatio`, `clampSplitRatio`, `hasActiveSplitPair`, `getSplitDividerBounds`, `updateSplitRatio` |
| **하단 마그네틱 스냅 (Snap Bottom)** | `플로팅 오실로스코프`를 화면 하단(`Snap Bottom`)에 자동 정렬·고정하는 기능. 창을 드래그하거나 리사이즈·최대화하면 스냅이 해제됨 | `isSnappedBottom`, `WorkspacePersistence.ts` |
| **Tear-off (보조 에디터 분리)** | `메인 플로팅 에디터` 탭 바의 `Tear-off` 버튼을 눌러 현재 파일을 `보조 플로팅 에디터` 창으로 분리해 2개 파일을 나란히 편집하는 동작 | `handleTearOff`, `FloatingSecondaryEditor` |
| **스냅샷 커서 (Read-Only Snapshot Cursor)** | 시뮬레이션 정지 상태에서 `파형 캔버스`를 클릭해 과거 사이클 시점을 선택하면, 해당 시점의 코드 줄·`Watch & MMIO` 값을 읽기 전용으로 조회하는 상태 (`Live Head`로 복귀) | `cursorSnapshot`, `FloatingOscilloscope` |
| **잠금 슬롯 (🔒 Locked Slot)** | 커리큘럼 진행 전까지 비활성화(`is-locked`)된 UI 슬롯. 예: `🔒 2. Build Pipeline`, `🔒 Oscilloscope`, `🔒 Makefile`, `🔒 UART0`, `🔒 -O2` | `WorkbenchShell`, `FloatingEditor`, `DiagnosticsDrawer`, `BuildPipelineOverlay` |
| **창 포커스 · 최소화 · 최대화 · 8방향 리사이즈** | 창 클릭 시 최상단(`zIndex`)으로 올라오는 포커스, 하단 도구 런처 바의 포커스 우선(Focus-first) 전환(닫힘/최소화→열기·복원+최상단 포커스, 가려진 창→최상단 포커스, 최상단 창→최소화), 창별 `_` 최소화, 화면 채우기(`□`/`❐`), 테두리·모서리 8방향 크기 조절 | `FloatingWindowFrame`, `ResizeHandles`, `WorkbenchLayout`, `toggleLauncherWindowFocusFirst` |
| **모드 전환 (Lab & Code / Build Pipeline / Tech Tree & Cert)** | 상단 HUD의 3개 탭으로 작업 모드를 전환하는 상태. `lab`에서는 플로팅 워크벤치와 브리핑 패널이 표시되고, 나머지 두 모드에서는 풀스크린 오버레이가 열림 | `layout.activeMode` (`'lab' \| 'build_pipeline' \| 'tech_tree'`) |
| **인라인 용어 툴팁 · 팝오버 (InlineConceptText)** | 미션 브리핑·매뉴얼 본문·진단 카드에서 해금된 용어 첫 등장에 점선 밑줄을 표시하고, 호버 시 요약 툴팁, 클릭 시 쉬운 비유와 `Concepts & Help`/`관련 기술 문서` 딥링크 팝오버를 띄우는 인터랙션 (`Esc`/바깥 클릭/`×`로 닫힘) | `InlineConceptText.tsx`, `useDatasheetNavigation.ts` |
