# Charge Craft UI 용어 사전 (`docs/ui-glossary.md`)

Charge Craft의 UI 영역, 도킹 패널, Electron 보조 창, 오버레이, 내부 컨트롤 및 인터랙션 상태에 대한 표준 용어 사전입니다.
AI에게 UI 수정·개선 작업을 지시할 때 아래 **대표 용어**를 사용하면 정확한 컴포넌트와 영역을 모호함 없이 지정할 수 있습니다.
도메인 핵심 개념은 루트 [`GLOSSARY.md`](../GLOSSARY.md)를 참고하세요.

---

## 1. 화면 전체 ASCII 레이아웃 맵

```text
+---------------------------------------------------------------------------------------------------+
| 커스텀 타이틀바 (TitleBar, 32px): [File] [Help]       Charge Craft vX.Y.Z            [─] [□] [×]  |
+---------------------------------------------------------------------------------------------------+
| 상단 HUD 바 (Top HUD)                                                                              |
| 좌: [Lab & Code | Build Pipeline | Tech Tree & Cert] (단색 SVG 세그먼트 컨트롤)                        |
| 우: [스포트라이트 가이드 다시 켜기(0-1 숨김 시)] [Ch N Certified] [회귀] [Left] [Bottom] [Right]         |
+---------------------------------------------------------------------------------------------------+
| [조건부] 업데이트 배너 (UpdateBanner): 상태/진행률 바, [지금 재시작하여 설치] [나중에] [다시 시도] [×] |
+---------------------------------------------------------------------------------------------------+
| 액티비티 | 왼쪽 사이드바 (리사이즈/접기) | 중앙 에디터 영역                 | 오른쪽 사이드바 (리사이즈/접기) |
| 바      | - Explorer (VFS 트리)      | - 활성 파일 탭 바 (Tab Bar)     | - Testbed 100% 전용           |
| (SVG)   | - Briefing (단독 배치)     | - 디버그 툴바 (Paused 시)     |   (헤더/클럭, 실행 컨트롤,     |
| [Expl.] | - Docs & Help (매뉴얼/용어) | - 코드 에디터 본문 (CodeMirror)|    PCB 그래픽 보드, LED/IO 카드,|
| [Brief] |                            |------------------------------|    전압 프리셋, Ch 4 결함 주입)|
| [Docs]  |                            | 하단 패널 (리사이즈/최대화/분할)| * 접힘 시 우측 끝 세로 Edge 탭 |
|         |                            | (Scope/Diag/Raw/.i/Watch/UART)|   [Testbed]로 축소             |
+---------------------------------------------------------------------------------------------------+
| 하단 상태바 (Status Bar): [Stage 1-1] [MCU: IDLE] [0 errors]   [Flash -- · SRAM --] [자동 업데이트 인디케이터?] |
+---------------------------------------------------------------------------------------------------+

[모드 전환 시 풀스크린 오버레이 · 조건부 가이드]
- Build Pipeline 선택 → 빌드 파이프라인 오버레이 (BuildPipelineOverlay)
- Tech Tree & Cert 선택 → 테크 트리 오버레이 (TechTreeOverlay)
- Stage 0-1 활성 시 → 웰컴 오리엔테이션 카드 + 7단계 스포트라이트 워크스루 (SpotlightOverlay: 딤 백드롭 + 컷아웃 + 말풍선)
- Stage 1-1 ~ ch5-cert 진입 시 → 스테이지 목표 다이얼로그 (StageGoalDialog: 중앙 목표 설명 모달)
```

---

## 2. 영역·창별 UI 용어 표

### 공통 셸 · 프레임 (Workbench Shell & Window Chrome)

| 대표 용어 | 화면 라벨 | 코드 파일 · 컴포넌트 | 역할 · 설명 |
| --- | --- | --- | --- |
| **워크벤치 루트 (WorkbenchShell)** | — | `src/renderer/workbench/WorkbenchShell.tsx` | VS Code 도킹 레이아웃, 좌·우 사이드바·하단 패널·상태바, 빌드·시뮬레이션·모드 전환 및 최상위 화면(`home`/`workbench`)을 총괄하는 최상위 컨테이너 |
| **게임 홈 화면 (HomeScreen)** | `RV32IM • IEC 61851-1 EVSE` (단색 볼트 SVG), `CHARGE CRAFT`, `이어하기` (`저장된 진행 기록이 없습니다` / 세이브 이름·스테이지·진행도 바·`Chapter Certification` 배지), `새로 시작`, `세이브 관리`, `종료`, `새 세이브 시작` 모달 (`세이브 이름` 입력, `취소` / `새 세이브로 시작`) | `src/renderer/workbench/HomeScreen.tsx`, `WorkbenchIcons.tsx`, `SaveManagerModal.tsx`, `useSaveManager.ts`, `WorkbenchShell.tsx` (`.cc-home-screen`, `.cc-home-secondary-actions`, `home-new-save-modal`) | 메인 앱 실행 시 `Top HUD`·하단 `Status Bar` 없이 `TitleBar`·`UpdateBanner` 아래에 먼저 표시되는 `D2`(좌측 정렬 메뉴 + 우측 오픈 여백) 타이틀 홈 화면. 최근 정상 세이브의 이름(`home-continue-save-name`)·현재 스테이지·클리어 수·진행도 바·최신 `Chapter Certification` 배지(`home-continue-cert`) 요약을 표시하며(정상 세이브가 없으면 비활성화), `새로 시작`/`세이브 관리`/`종료` 버튼을 하단 액션 행에 배치함. 기존 세이브 보유 시 `새로 시작` 클릭으로 비파괴 `새 세이브 시작` 모달(`suggestDefaultSaveName` 기본 이름 제안·`validateSaveName` 빈 값 검증·`Escape` 취소 후 `Stage 0-1` 테크 트리 진입)을 열고, `세이브 관리`로 전용 모달을 연다 |
| **세이브 관리 모달 (SaveManagerModal)** | `세이브 관리`, `ZIP에서 새 세이브로 가져오기`, `닫기`, `저장된 세이브 프로필이 없습니다.`, `활성`, `상위 버전 (vN)`, `손상됨`, `Stage {id} · {cleared}/{total} Cleared`, `최종 수정: {시각}`, `불러오기`, `이름 변경` (`저장`/`취소`), `복제`, `ZIP 내보내기`, `삭제` (`삭제하시겠습니까?`, `취소`/`삭제`) | `src/renderer/workbench/SaveManagerModal.tsx`, `useSaveManager.ts`, `zipDownload.ts`, `HomeScreen.tsx`, `WorkbenchShell.tsx` (`.cc-save-manager-modal`, `.cc-save-card`) | 홈 화면에서 모든 세이브 프로필 카드(활성 배지, 스테이지/클리어 수/최신 인증 배지, 최종 수정 시각)를 표시하고 불러오기·이름 변경(`validateSaveName` 검증)·복제·삭제 확인·세이브별 ZIP 내보내기 및 `ZIP에서 새 세이브로 가져오기`를 수행하는 모달(`Escape` 키로 삭제 확인 → 이름 변경 → 모달 순차 닫기). `'future_version'` 및 `'corrupt'` 세이브는 경고 배지와 격리 안내 문구를 표시하며 불러오기·이름 변경·복제·ZIP 내보내기 버튼을 비활성화(삭제만 허용)한다 |
| **커스텀 타이틀바 (TitleBar)** | `File` (`홈 화면으로` — 인게임 전용·구분선 위, `종료`), `Help` (`Docs & Help` — 인게임 전용, `업데이트 확인…` / 상태별 동적 라벨, `버전 정보`), `Charge Craft vX.Y.Z` | `src/renderer/workbench/TitleBar.tsx`, `WorkbenchShell.tsx`, `AuxiliaryWindowView.tsx` (`.cc-titlebar`) | 메인 창과 보조 창 최상단의 32px 드래그 가능 커스텀 창 크롬. 메인 창에서는 좌측 `File`/`Help` 드롭다운 메뉴(홈 화면에서는 `File > 홈 화면으로`와 `Help > Docs & Help` 제외, 업데이트 상태 연동 포함)와 중앙 앱 타이틀·버전을 표시하고, 보조 창에서는 메뉴 없이 `Charge Craft vX.Y.Z — {대상}`을 표시함 |
| **상단 HUD 바 (Top HUD)** | `Lab & Code`, `Build Pipeline`, `Tech Tree & Cert`, `Left`, `Bottom`, `Right` | `WorkbenchShell.tsx`, `WorkbenchIcons.tsx` (`.cc-top-hud`, `.cc-hud-modes`) | 좌측 `A2` 세그먼트 컨트롤 모드 전환 네비게이션(단색 1.5px SVG 아이콘 + 텍스트, 잠금 시 단색 자물쇠 SVG)과 우측 인증/회귀 배지·패널 분할 SVG 토글 버튼을 담는 상단 헤더 바 |
| **좌측 액티비티 바 (Activity Bar)** | `Explorer`, `Briefing`, `Docs & Help` | `WorkbenchShell.tsx`, `WorkbenchIcons.tsx` (`.cc-activity-bar`) | 단색 1.5px SVG 아이콘으로 왼쪽 사이드바 뷰 전환 및 활성 아이콘 재클릭 시 왼쪽 사이드바 접기/펼치기 |
| **왼쪽 사이드바 (Left Sidebar)** | `EXPLORER`, `BRIEFING`, `DOCS & HELP` | `ExplorerSidebar.tsx`, `MissionBriefingPanel.tsx`, `FloatingDatasheet.tsx` | `Explorer`(VFS 파일 트리), `Briefing`(미션 브리핑 단독 배치, 신규 진입·스테이지 전환 시 기본 오픈), `Docs & Help` 뷰를 담는 리사이즈·접기 가능 사이드바 |
| **오른쪽 사이드바 · Edge 탭 (Right Sidebar / Edge Tab)** | `TESTBED // STAGE {id}`, `›`, `Testbed` | `WorkbenchShell.tsx` (`.cc-right-sidebar`, `.cc-right-edge-tab`), `TestbedStage.tsx` | `Testbed` 전용 100% 오른쪽 사이드바. 리사이즈 가능하며 접힘 시 우측 끝 세로 `Testbed` edge 탭으로 축소됨 |
| **하단 상태바 (Status Bar)** | `Stage {id}`, `MCU: ...`, `N errors`, `Flash ... · SRAM ...`, `업데이트 확인 중…` / `업데이트 다운로드 준비 중…` / `업데이트 다운로드 중… (N%)` (조건부) | `src/renderer/workbench/StatusBar.tsx` | 현재 스테이지, 가상 MCU 상태, 진단 카운트(클릭 시 Diag 열기), Flash/SRAM 사용량을 상시 표시하며, 백그라운드 자동 업데이트(`source === 'auto'`) 진행 중(`checking`/`available`/`downloading`)일 때만 우측 끝에 진행 인디케이터를 표시함 |
| **업데이트 배너 (UpdateBanner)** | `지금 재시작하여 설치` / `설치 준비 중…`, `나중에`, `다시 시도`, `×`, 진행률 바, `미저장 파일 확인` 모달 (`취소`/`재시작하여 설치`) | `src/renderer/workbench/UpdateBanner.tsx`, `WorkbenchShell.tsx` (`.cc-update-banner`) | 메인 `WorkbenchShell` 상단 HUD 바로 아래에 렌더링되는 슬림 업데이트 배너. 자동 확인(`source: 'auto'`)은 `downloaded` 상태에서만 표시하고, 수동 확인(`source: 'manual'`)은 `idle` 외 전 상태(`checking`·`available`·`downloading` 진행률 바·`downloaded`·`up-to-date`·`error`·`unsupported`)를 표시함. 설치 진행 중(`isInstalling`)에는 `설치 준비 중…`으로 전환되고 `지금 재시작하여 설치`/`나중에` 버튼이 비활성화되며, 설치 거절 또는 미저장 확인 모달 취소 시 복구됨. `AuxiliaryWindowView`에는 렌더링하지 않음 |
| **챕터 인증 배지** | `Ch 1~4 Certified`, `Final EVSE Certified` | `WorkbenchShell.tsx` (`.cc-hud-badge.is-cert`) | 챕터 인증(`ch1-cert` ~ `ch5-cert`) 통과 시 상단 HUD 우측에 표시되는 인증 배지 |
| **회귀 상태 배지** | `회귀 경고: ...` / `Ch N 회귀: 통과` | `WorkbenchShell.tsx` (`.cc-hud-badge`) | 누적 스테이지 회귀 발생 여부 표시 및 클릭 시 테크 트리 오버레이로 이동 |
| **스포트라이트 워크스루 (SpotlightOverlay)** | `Stage 0-1 오리엔테이션`, `가이드 시작하기 →`, `Stage 0-1 가이드 · N / 7`, `← 이전`, `다음 →`, `투어 숨기기`, `↓ 하이라이트된 위치로 이동`, `◫ 코드와 나란히 보기`, `◫ 단일 탭으로 합치기`, `스포트라이트 가이드 다시 켜기` | `src/renderer/workbench/SpotlightOverlay.tsx`, `spotlightWalkthroughModel.ts` (`.cc-spotlight-overlay`, `.cc-spotlight-welcome-card`, `.cc-spotlight-split-toggle-btn`, `.is-scrolling`) | Stage `0-1` 미클리어 진입 시 중앙 웰컴 오리엔테이션 카드(실습실 소개·3영역 안내·첫 목표 `STATUS LED`)를 먼저 표시하고, 이후 7단계(`STATUS LED 확인` → `미션 브리핑 읽기` → `GPIO 데이터시트 열기` → `Pin 1 확인` → `Pin 1 코드 2줄 작성` → `Sandbox Run` → `Verify`)를 안내하는 인터랙티브 투어 오버레이. 내부 스크롤 실시간 추적·컨테이너 클리핑·이탈 시 위치 복귀 버튼을 제공하며, Step 4·5에서는 `[◫ 코드와 나란히 보기]` / `[◫ 단일 탭으로 합치기]` 토글로 좌측 `src/main.c` + 우측 `mcu-gpio` 2패인 분할·병합을 지원하고, 숨김 시 상단 HUD 우측 `스포트라이트 가이드 다시 켜기` 버튼(단색 SVG 아이콘)으로 직전 단계에서 재개 가능 (`1-1` 이상에서는 자동 표시되지 않음) |
| **스테이지 목표 다이얼로그 (StageGoalDialog)** | `Stage {id} · CH {N}`, `Stage {id} · BONUS`, `Stage {id} · CERT`, `CLEARED`, `GOAL`, `미션 시작하기 →`, `확인`, `×` | `src/renderer/workbench/StageGoalDialog.tsx`, `stageGoalDialogModel.ts` (`.cc-stage-goal-dialog`, `.cc-stage-goal-dialog-backdrop`) | Stage `1-1` ~ `ch5-cert` 진입 시 표시되는 중앙 목표 설명 모달(`0-1` 제외). 일반(`CH N`)·보너스(`BONUS`)·인증(`CERT`) 배지, 클리어 재진입 시 `CLEARED` 배지 및 `확인` 버튼, 스테이지 전용 인트로(`headline`, `oneLiner`, `bullets`, `goal`)와 단일 하단 CTA 버튼, `×`/백드롭/`Escape` 닫기를 제공함 |

### 테스트베드 영역 (`TestbedStage` — 오른쪽 사이드바 100%)

| 대표 용어 | 화면 라벨 | 코드 파일 · 컴포넌트 | 역할 · 설명 |
| --- | --- | --- | --- |
| **테스트베드 스테이지 (TestbedStage)** | `TESTBED // STAGE {id}`, `? 사용법`, `›` | `src/renderer/workbench/TestbedStage.tsx` (`.cc-testbed-stage`) | 오른쪽 사이드바 100%를 차지하는 시뮬레이션 무대 컨테이너, 헤더 사용법 토글(`? 사용법`), 접기(`›`) 컨트롤 |
| **테스트베드 헤더 / 클럭 표시부 · 미니 가이드** | `TESTBED // STAGE {id}`, `? 사용법`, `IDLE`/`RUNNING`/`PAUSED`, `10 MHz · ... ms (... cyc)`, `Testbed 2단계 사용 흐름` | `TestbedStage.tsx` (`.cc-testbed-header`, `.cc-testbed-usage-guide`) | 현재 스테이지, 가상 MCU 실행 상태, 경과 시간(ms), 누적 사이클 표시 및 `? 사용법` 클릭 시 펼치기/접기되는 2단계(`Sandbox Run` → `Verify`) 미니 가이드 |
| **테스트베드 실행 · 채점 컨트롤 바** | `실험실 실행 (Sandbox)` (`Sandbox Run`, `Pause`, `Reset`, `Speed` `1x`~), `미션 채점 · 제출 (Verify)` (`Verify`) | `TestbedStage.tsx` (`.cc-sandbox-controls`, `.cc-testbed-control-group`) | 자유 실행·관찰 그룹(`Sandbox`)과 자동 채점·제출 그룹(`Verify`)으로 분리된 컨트롤 바 및 버튼별 역할 설명 호버 툴팁(`title`) |
| **테스트베드 Verify 인라인 결과 카드 (VerifyFeedbackCard)** | `PASS`, `FAIL`, `BUILD ERROR`, `N/N 통과`, `빌드 오류`, `코드 수정됨 · 재검증 필요`, `다음: {stageId} →`, `테크 트리`, `진단 보기`, `진단 패널 보기`, `×` | `TestbedStage.tsx`, `VerifyScenarioList.tsx`, `VerifyRegressionBanner.tsx`, `verifyFeedbackModel.ts`, `WorkbenchShell.tsx` (`.cc-verify-feedback-card`) | `Verify` 버튼 아래에 마지막 검증 결과와 시나리오별 `✓`/`✕`/`○` 체크리스트, 빌드 오류 요약, `PASS` 시 누적 회귀 경고 배너(`VerifyRegressionBanner`), 다음 메인(비보너스 우선) 스테이지 추천 CTA·테크 트리·진단 보기 CTA를 표시하는 인라인 카드. 코드 수정 시 stale 배지를 표시한 채 유지되며, 스테이지 전환·새 Verify 시작 시 초기화되고 `×`로 닫을 수 있음 |
| **Verify 클리어 모달 (VerifyClearModal)** | `PASS`, `N/N 통과`, `{stageTitle}`, `다음 진행 스테이지`, `다음 스테이지로 이동 →`, `테크 트리 보기`, `계속 코드 보기`, `×` | `src/renderer/workbench/VerifyClearModal.tsx`, `VerifyScenarioList.tsx`, `VerifyRegressionBanner.tsx`, `verifyFeedbackModel.ts`, `WorkbenchShell.tsx` (`.cc-verify-clear-modal`) | `Verify`가 `PASS`로 완료될 때마다(최초 클리어·재통과 포함) 화면 중앙에 표시되는 클리어 모달. 통과 시나리오 요약, 누적 회귀 발생 시 실시간 회귀 경고 배너(`VerifyRegressionBanner`), 다음 추천 스테이지 안내, 다음 스테이지 이동·테크 트리 전환·모달 닫기(`계속 코드 보기`/`×`/백드롭/`Escape`)를 제공하며, 닫은 뒤에도 `Testbed` 인라인 `PASS` 카드는 유지됨 |
| **Verify 회귀 경고 배너 (VerifyRegressionBanner)** | `⚠ 누적 회귀 감지: 이전 스테이지 재검증이 필요합니다 ({stageIds})`, `{stageId} 이동 →`, `테크 트리에서 확인` | `src/renderer/workbench/VerifyRegressionBanner.tsx`, `TestbedStage.tsx`, `VerifyClearModal.tsx` (`.cc-verify-regression-banner`) | `Verify` 통과(`PASS`) 직후 백그라운드 누적 회귀 재검증에서 이전 스테이지가 `needs_reverify`로 판정되면 인라인 `PASS` 카드와 열려 있는 `VerifyClearModal` 양쪽에 실시간으로 표시되는 경고 배너. 영향받은 스테이지 ID 목록, 해당 스테이지 바로 이동 버튼, 테크 트리 열기 액션을 제공하며 회귀가 없으면 표시되지 않음 |
| **테스트베드 PCB 그래픽 보드 (TestbedPcbBoard)** | `RV32IM MCU`, `FAULT`, `STATUS LED`, `FAULT LED`, `COIL (OPEN/CLOSED)`, `AUX ON/OFF`, `Hi-Z!`, `EXPANSION SLOT` | `TestbedPcbBoard.tsx`, `testbedBoardModel.ts` (`.cc-pcb-board-wrap`) | Stage 1-2 기준 Virtual MCU와 4개 부품(`P0`/`P1`/`P2`/`P8`) 구리 트레이스 신호 흐름(단발 펄스·연속 흐름·`GPIO_DIR` Hi-Z 경고), `PAUSED`/스냅샷 커서 일시정지, 배속(`0.1x~5x`) 클램핑 속도 스케일링, `HARDFAULT` 붉은 경고/`FAULT` 배지, `AUX SW` 직접 클릭 토글 및 부품 호버 핀/MMIO 툴팁(`.cc-pcb-tooltip`) 제공 |
| **하드웨어 LED · 입출력 카드** | `STATUS LED (Pin 1)`, `FAULT LED (Pin 2)`, `CONTACTOR COIL (Pin 0)`, `AUX INPUT (Pin 8)` | `TestbedStage.tsx` (`.cc-testbed-leds`) | `B1` `2×2` 컴팩트 타일 그리드 기반 GPIO 출력 상태 시각화 카드 및 `AUX INPUT` 수동 `ON/OFF` 토글 버튼 |
| **아날로그 전압 프리셋 패널** | `CP VOLTAGE (CH0)`, `PP VOLTAGE (CH1)` | `TestbedStage.tsx` (`VoltagePresetGroup`, `.cc-analog-presets`) | `340px` 사이드바 1열(`100%` 전체 폭) 카드에 배치된 ADC0 채널별 전압 프리셋 버튼 및 현재 mV 수치 표시 (스테이지 `1-5` 이후 표시) |
| **EVSE 상태 배지 · 결함 주입 패널** | `EVSE CP / PP STATE`, `D1 Diode Short`, `Inject CP Glitch`, `RCD Trip`, `Relay Weld`, `Overcurrent`, `Over-Temp` | `TestbedStage.tsx` (`testbed-evse-controls`, `.cc-analog-presets`) | `340px` 사이드바 1열(`100%` 전체 폭) 카드에 배치된 IEC 61851-1 CP/PP 상태·PWM 듀티 배지 및 하드웨어 결함 주입 토글/버튼 (Ch 4 이후 표시) |

### 에디터 · 파일 탐색기 · 하단 패널 (`ExplorerSidebar`, `CodeMirrorEditor`, `DiagnosticsDrawer`)

| 대표 용어 | 화면 라벨 | 코드 파일 · 컴포넌트 | 역할 · 설명 |
| --- | --- | --- | --- |
| **파일 탐색기 사이드바 (ExplorerSidebar)** | `EXPLORER`, `CHARGE_CRAFT`, `include`, `src`, `New File`, `New Folder`, `Collapse All`, `▾`/`▸`, `Rename`, `Delete`, `Copy Path`, `●`, 진단 배지/점, `Makefile` (잠금 아이콘), `삭제 확인 모달` (`취소`/`삭제`) | `src/renderer/workbench/ExplorerSidebar.tsx`, `src/renderer/workbench/explorerTreeModel.ts` | 왼쪽 사이드바 `Explorer` 뷰의 VS Code 스타일 임의 깊이 중첩 폴더 트리(인덴트 가이드·폴더/확장자 SVG 아이콘·파일명 표시), 접기/펼치기 섹션, 선택 폴더 대상 파일/세션 빈 폴더 인라인 생성, 우클릭 컨텍스트 메뉴(`New File`/`New Folder`/`Rename`/`Delete`/`Copy Path`), 키보드 탐색(`↑`/`↓`/`←`/`→`/`Enter`/`F2`/`Delete`/`Escape`), 드래그 앤 드롭 파일·하위 폴더 이동(드롭 대상 하이라이트·보호/루트/자기 하위/충돌 차단 및 인라인 에러 피드백), 미저장 `●` 및 진단 에러/경고 배지·상위 폴더 버블업, 삭제 확인 모달 및 Ch 4 이전 잠금 슬롯 표시 영역 |
| **에디터 상단 바 (Tab Bar)** | 활성 파일명, `●` 미저장 표시, `×` 탭 닫기, 우클릭 메뉴(`↗ 새 창으로 분리`, `◫ 오른쪽으로 분할`), 드래그 아웃 배지(`↗ 놓으면 새 창으로 분리`) | `PaneWorkspace.tsx` (`.cc-tab-bar`, `.cc-editor-tab`, `.cc-tab-context-menu`, `.cc-tab-popout-badge`) | 패인별 다중 탭 전환·닫기·드래그 앤 드롭·우클릭(`↗ 새 창으로 분리`, `◫ 오른쪽으로 분할`) 및 창 밖·`상단 HUD 바 (Top HUD)`·창 경계 드래그 시 `↗ 놓으면 새 창으로 분리` 배지 표시 후 드롭으로 보조 창 분리를 제공하는 순수 탭 전용 바 |
| **다중 탭 2패인 에디터 (PaneWorkspace)** | `primary` / `secondary` 패인, 수직 분할선, 좌·우 분할 프리뷰 오버레이 | `src/renderer/workbench/PaneWorkspace.tsx` (`.cc-pane-workspace`, `.cc-pane-split-sash`, `.cc-editor-split-preview`, `.cc-editor-doc-view`) | 좌·우 2패인 분할(`25%~75%` 드래그 조절, 보조 패인 마지막 탭 닫힘 시 자동 축소), 단일 패인 본문 좌·우 가장자리 드래그 분할 프리뷰 및 드롭 분할(단일 탭 복제·다중 탭 이동), 2패인 본문/탭 바 드롭 이동, 코드 파일 및 `Docs & Help` 문서 탭(`SectionDetailView`/`ConceptDetailView`) 렌더링 지원 |
| **디버그 툴바 (Debug Toolbar)** | `Continue`, `Step Over`, `Step Into`, `Inst Step (1 cyc)`, `Snapshot Cursor (Read-Only)` | `PaneWorkspace.tsx` (`.cc-debug-toolbar`) | 시뮬레이션 일시정지(`paused`) 상태에서 소스·명령어 단위 단계 실행 및 스냅샷 커서 읽기 전용 상태를 표시하는 툴바 |
| **코드 에디터 본문 (CodeMirrorEditor)** | — | `src/renderer/workbench/CodeMirrorEditor.tsx` | C/Makefile 구문 강조, 브레이크포인트 거터(`●`), 실행 줄 하이라이트, 심볼→매뉴얼 이동 제공 |
| **진단·디버그 드로어 (DiagnosticsDrawer)** | `Oscilloscope`, `Auto-Error / Diag (N)`, `Raw Log`, `.i Preview`, `Watch & MMIO`, `UART0` (미해금 시 단색 자물쇠 SVG), `↗ 새 창으로 분리`, `◫ Split Watch`, `□`/`❐`, `×` | `src/renderer/workbench/DiagnosticsDrawer.tsx` | 하단 패널(`cc-bottom-panel`)에 표시되는 6탭 통합 드로어. 상단 경계 드래그 리사이즈·최대화·좌·우 분할(`Oscilloscope` + `Watch & MMIO`) 및 `Oscilloscope` 보조 창 분리 지원 |
| **오실로스코프 패널 (OscilloscopePanel)** | `CONTACTOR_COIL`, `STATUS_LED`, `FAULT_LED`, `CONTACTOR_AUX`, `UART_TX`, `CP_VOLT`, `PP_VOLT`, `Read-Only Snapshot`, `Live Head` | `src/renderer/workbench/OscilloscopePanel.tsx` | 60Hz Min-Max 파형 캔버스 및 파형 클릭 시 스냅샷 커서(`Read-Only Snapshot`) 선택 뷰 (스테이지 `1-3`부터 해금) |
| **보조 창 뷰 (AuxiliaryWindowView)** | `{파일명}` / `{문서 제목}` / `Oscilloscope`, `●`, `Snapshot Cursor (Read-Only)`, `× 메인으로 복귀` | `src/renderer/workbench/AuxiliaryWindowView.tsx` (`.cc-aux-window`) | 별도 Electron 보조 창으로 분리된 에디터 탭(`file`/`doc`) 또는 `Oscilloscope`를 렌더링하고 메인 창과 실시간 IPC 동기화하는 뷰 |
| **진단 카드 탭** | `Auto-Error / Diag (N)`, `Datasheet: ...`, `Quick Fix` (번개 SVG) | `DiagnosticsDrawer.tsx` (`activeTab === 'diag'`) | 빌드/런타임 에러 카드 목록. 클릭 시 해당 파일·줄로 이동하고 인라인 용어 강조(툴팁·팝오버)·매뉴얼 링크·Quick Fix 제공 |
| **원본 빌드 로그 탭** | `Raw Log` | `DiagnosticsDrawer.tsx` (`activeTab === 'raw'`) | 컴파일러·링커의 원본 텍스트 출력 로그 뷰 |
| **전처리 미리보기 탭** | `.i Preview` | `DiagnosticsDrawer.tsx` (`activeTab === 'preprocessed'`) | 마지막 성공 빌드의 전처리(`.i`) 결과 코드 뷰 |
| **워치 · MMIO 패널 (DebugWatchPanel)** | `Watch & MMIO`, `32-bit MMIO (SYS / GPIO / UART0 / ADC0 / TIM0 / IRQ_CTRL / EXTI / WDT)`, `Global Variables (.symtab)` | `src/renderer/workbench/DebugWatchPanel.tsx` | 현재(또는 스냅샷 커서) 시점의 PC, 전 주변장치(`SYS`·`GPIO`·`UART0`·`ADC0`·`TIM0`·`IRQ_CTRL`·`EXTI`·`WDT`) 32비트 MMIO 레지스터·비트필드(범용 GPIO 핀 `P8`/`P2`/`P1`/`P0` 등 표기), `.symtab` 전역변수(4B 스칼라 `uint`/`int`/`hex`/`float`, 8B 스칼라 `uint`/`int`/`hex`/`double`, 1B·2B 스칼라 `uint`/`int`/`hex` 순환) 표시 |
| **UART 시리얼 모니터 탭** | `UART0` (`UART0 Serial Console`), `Clear` | `DiagnosticsDrawer.tsx` (`activeTab === 'uart0'`) | 가상 MCU `UART0` 송신 텍스트 출력 뷰 (스테이지 `1-4` 클리어 시 해금) |

### 도킹 문서 & 도움말 (`FloatingDatasheet` & 에디터 문서 탭)

| 대표 용어 | 화면 라벨 | 코드 파일 · 컴포넌트 | 역할 · 설명 |
| --- | --- | --- | --- |
| **도킹 문서 & 도움말 (FloatingDatasheet)** | `DOCS & HELP` | `src/renderer/workbench/FloatingDatasheet.tsx` | 왼쪽 사이드바 `Docs & Help` 뷰에 도킹된 4탭 전환·통합 검색·목차(TOC) 패널. 항목 클릭 시 중앙 `PaneWorkspace`에 전용 문서 탭을 열어 코드와 나란히 열람함 |
| **매뉴얼 툴바** | `Virtual MCU Datasheet`, `IEC 61851-1 & Testbed Spec`, `C & Build Guide`, `Concepts & Help`, 통합 검색 입력창 | `FloatingDatasheet.tsx` (`.cc-ds-toolbar`) | 4개 매뉴얼·개념 탭 전환 및 4탭 통합 키워드·레지스터 검색 필터 |
| **매뉴얼 목차 사이드바 (TOC)** | `현재 스테이지 핵심` / `전체` 필터(`Concepts & Help` 탭), 섹션·용어 목록 (잠금 항목 포함) | `FloatingDatasheet.tsx` (`.cc-ds-toc`) | 현재 탭 또는 4탭 통합 검색 결과의 섹션·용어 목차 리스트 |
| **매뉴얼 본문 뷰 (SectionDetailView)** | 설명, 관련 보드 핀 배정 열기 딥링크, 코드 예제, 메모리 맵, `전체 복사` / `복사됨!` (단색 SVG), `데이터시트 읽는 법` (단색 SVG), 정적 레지스터 스펙 카드 (`Reset: 0x...`), 32-bit 비트 배치도 (`DIR`/`OUT`/`IN`/`BSRR`) | `FloatingDatasheet.tsx`, `docMarkdownFormatter.ts`, `PaneWorkspace.tsx` (`.cc-editor-doc-view`) | 중앙 에디터 문서 탭에 렌더링되는 순수 정적 기술 문서 본문, 연관 섹션 딥링크 버튼(`Testbed I/O 및 핀 배정` 등), 헤더 우측 Markdown 전체 클립보드 복사 버튼(해금 항목 전용·정적 스펙만 복사), 접이식 데이터시트 읽는 법 4항목 가이드, 컬럼 헤더 툴팁, GPIO `DIR`/`OUT`/`IN`/`BSRR` 정적 32비트 비트 배치도 표시 뷰 (`Live` 값·열·행 하이라이트 없음) |
| **개념 상세 카드 (ConceptDetailView)** | `전체 복사` / `복사됨!` (단색 SVG), `한 줄 요약`, `쉬운 비유`, `Charge Craft에서는?`, `간단 예시`, `관련 기술 문서 열기` | `FloatingDatasheet.tsx`, `docMarkdownFormatter.ts`, `PaneWorkspace.tsx` (`.cc-concept-card`) | 중앙 에디터 문서 탭에 렌더링되는 `Concepts & Help` 5-섹션 용어 설명 카드, 헤더 우측 Markdown 전체 클립보드 복사 버튼 및 관련 기술 문서 딥링크 |

### 미션 브리핑 (`MissionBriefingPanel` — 왼쪽 사이드바 `Briefing` 뷰 단독 배치)

| 대표 용어 | 화면 라벨 | 코드 파일 · 컴포넌트 | 역할 · 설명 |
| --- | --- | --- | --- |
| **미션 브리핑 (MissionBriefingPanel)** | `BRIEFING — {title}`, `ACTIVE`/`CLEARED`, `GPIO 데이터시트 바로가기`, `이 스테이지 필수 C 문법 가이드`, `이 스테이지 핵심 용어 보기` | `src/renderer/workbench/MissionBriefingPanel.tsx` | 왼쪽 사이드바 `Briefing` 뷰에 단독 배치되어 `C1` 여백/구분선 중심으로 현재 스테이지 목표·제약 조건·체크리스트·힌트·GPIO 데이터시트/필수 C 문법/핵심 용어 바로가기를 표시하는 패널 |
| **미션 목표 · 제약 조건** | `미션 목표`, `제약 조건` | `MissionBriefingPanel.tsx` (`.cc-briefing-goal-box`, `.cc-briefing-constraints`) | 스테이지 배경 설명, 좌측 액센트 콜아웃(`미션 목표`) 및 외곽 박스 없는 구현 제약 조건 목록 |
| **미션 체크리스트 · 함수 스텁 복사** | `미션 체크리스트`, `함수 스텁 복사` / `✓ 스텁 복사됨!` | `MissionBriefingPanel.tsx` | 하단 구분선으로 정돈된 스테이지 달성 항목 목록과 함수 시그니처 스텁 클립보드 복사 버튼 |
| **힌트 (개별 토글)** | `힌트`, `힌트 1단계`~`3단계`, `접기 ▴`, `모두 접기`, `해당 매뉴얼 열기` | `MissionBriefingPanel.tsx` (`.cc-hint-actions`) | 단계별 힌트 카드를 독립적으로 열고 재클릭으로 접는 컨트롤(모두 접힌 상태에서 빈 안내 박스 미표시) 및 관련 데이터시트 섹션 바로가기 버튼 |

### 전체 화면 모드 오버레이 (`BuildPipelineOverlay`, `TechTreeOverlay`)

| 대표 용어 | 화면 라벨 | 코드 파일 · 컴포넌트 | 역할 · 설명 |
| --- | --- | --- | --- |
| **빌드 파이프라인 오버레이 (BuildPipelineOverlay)** | `[2. Build Pipeline]`, `Build Now`, `Lab & Code로 돌아가기`, `Makefile SSOT` | `src/renderer/workbench/BuildPipelineOverlay.tsx` | 스테이지 `2-2` 이후 해금되는 전처리→컴파일→링킹 시각화·설정 오버레이 |
| **컴파일 타겟 카드** | `1. Compile Targets (.c → .o)` | `BuildPipelineOverlay.tsx` | 컴파일 대상 `.c` 소스 체크박스 목록 (Ch 4에서는 읽기 전용) |
| **컴파일러 플래그 카드** | `2. Compiler Flags (-I / -D / -Wall / -O2 / FPU)`, `-Wall`, `-O2`, `-march=rv32imf (단정밀도 HW FPU)`, `-Wdouble-promotion (double 암묵적 승격 경고)`, `Include Paths (-I)`, `Macro Defines (-D)` | `BuildPipelineOverlay.tsx` | 경고/최적화/단정밀도 FPU/`-Wdouble-promotion` 옵션 및 `-I`/`-D` 태그 에디터 (Ch 3+ `Makefile SSOT` 구간에서는 `Makefile`에 선언된 플래그 상태를 읽기 전용으로 반영) |
| **링크 타겟 카드** | `3. Link Targets (.o → .elf)` | `BuildPipelineOverlay.tsx` | 최종 `.elf`에 링크할 `.o` 오브젝트 선택 목록 |
| **아티팩트 파이프라인 노드** | `4. Artifact Pipeline Nodes (.i / .o / .elf)`, `Rebuilt`/`Cached` | `BuildPipelineOverlay.tsx` (`.cc-pipeline-nodes`) | `.c → .i → .o → .elf` 흐름 버튼 및 증분 빌드 상태 배지 |
| **아티팩트 인스펙터 패널** | `.i Preprocessed Inspector`, `.o Symbol Table`, `Soft-Float`, `.elf Memory Map` | `BuildPipelineOverlay.tsx` (`artifact-inspector-panel`) | 선택한 `.i` 코드, `.o` 심볼 테이블(`T/U/t` 및 Soft-Float 런타임 헬퍼 심볼 `Soft-Float` 배지), `.elf` Flash/SRAM 섹션 맵 표시 |
| **Makefile 미리보기 / SSOT 카드** | `5. Active Makefile (SSOT)` / `5. Read-Only Makefile Preview` | `BuildPipelineOverlay.tsx` (`build-makefile-preview`) | 생성된 Makefile 또는 Ch 4 활성 Makefile 내용 표시 카드 |
| **테크 트리 오버레이 (TechTreeOverlay)** | `Abstraction Ladder — 5-Chapter Tech Tree & Certification`, `.zip 백업 내보내기`, `.zip 백업 가져오기`, `Lab & Code로 돌아가기`, `← 홈 화면` | `src/renderer/workbench/TechTreeOverlay.tsx`, `WorkbenchShell.tsx`, `zipDownload.ts` | 5개 챕터 진행도, 수직 PCB 의존성 트리, 스테이지 선택/이동, 마일스톤 스냅샷·v4 `.zip 백업 내보내기`/v1~v4 `.zip 백업 가져오기`(`.cc-zip-status` 상태 메시지) 및 홈 화면 복귀(`[← 홈 화면]`)를 관리하는 전체 화면 오버레이 |
| **ZIP 가져오기 확인 모달** | `ZIP 가져오기 확인`, `선택한 백업 파일({fileName})을 어떻게 가져오시겠습니까?`, `현재 세이브에 덮어쓰기`, `새 세이브로 가져오기`, `취소` | `src/renderer/workbench/TechTreeOverlay.tsx`, `WorkbenchShell.tsx` (`zip-import-confirm-modal`, `pendingImportZip`, `handleConfirmImportZip`) | 인게임 테크 트리에서 `.zip 백업 가져오기` 파일 선택 시 즉시 덮어쓰지 않고 현재 세이브 덮어쓰기(`'overwrite'`)·새 세이브 프로필 생성(`'new'`)·취소(`Escape` 포함)를 선택하도록 확인하는 모달 |
| **테크 트리 툴바 · 조작 안내** | `CH 1`~`CH 5`, `이동: 휠 스크롤 / 빈 공간 드래그 \| 줌: Ctrl + 휠 또는 좌측 하단 버튼 \| 열기: 더블클릭` | `TechTreeOverlay.tsx` (`.cc-tech-toolbar`) | 챕터별 퀵 점프 버튼(`cleared/total`)과 트리 이동·줌·열기 조작 안내 바 |
| **수직 PCB 테크 트리 캔버스** | `CLEARED`, `CERTIFIED · 인증 완료`, `ACTIVE`, `회귀 경고`, `LOCKED`, `BONUS` (별 SVG), `CERT GATE`, `NOW` | `TechTreeOverlay.tsx`, `techTreeLayout.ts` (`.cc-tech-viewport`) | 3열 스파인 구조의 챕터 존 밴드, PCB 직각선 SVG 의존성 엣지(호버 시 경로 하이라이트), 휠 스크롤/`Ctrl+휠` 줌·드래그 패닝·좌측 하단 줌 바(`폭 맞춤`, `현재 스테이지`) |
| **노드 인스펙터 패널** | `학습 목표 / 요약`, `해금 조건 (Milestone)`, `선행 노드 (Requires)`, `후속 해금 노드 (Unlocks)`, `이 스테이지로 이동` | `TechTreeOverlay.tsx` (`.cc-tech-inspector`) | 단일 클릭으로 선택한 노드의 상세 정보, 선행/후속 노드 이동 칩, 스테이지 진입 CTA를 표시하는 우측 패널 |
| **마일스톤 스냅샷 스트립** | `Chapter Certification 마일스톤 스냅샷`, `전체 파일 복원`, `이 파일 복원`, `접기 ✕` | `TechTreeOverlay.tsx` (`.cc-snapshots-panel`) | 하단 상시 표시 슬림 바. 스냅샷 클릭 시 파일별 Diff 뷰어 및 복원 컨트롤이 펼쳐짐 |

---

## 3. UI 인터랙션 · 상태 용어 사전

| 대표 용어 | 설명 | 관련 코드 · 상태 키 |
| --- | --- | --- |
| **액티비티 바 뷰 전환 · 접기 (Activity Bar Toggle)** | `Explorer`, `Briefing`, `Docs & Help` 아이콘 클릭 시 해당 뷰로 전환하고 `leftSidebar.isOpen`을 펼치며, 이미 열린 활성 아이콘을 재클릭하면 왼쪽 사이드바를 접음 | `toggleActivityBarView`, `leftSidebar.view`, `leftSidebar.isOpen` |
| **좌·우 사이드바 및 하단 패널 경계 드래그 리사이즈 · 기본 크기 복원** | 좌·우 사이드바(`cc-sash-vertical`) 및 하단 패널 상단 경계(`cc-sash-horizontal`)를 드래그해 크기를 클램핑 범위 내에서 조절하고, 더블클릭 시 기본값(`260px` / `340px` / `240px`)으로 복원함 | `setLeftSidebarWidth`, `setRightSidebarWidth`, `setBottomPanelHeight`, `bottom-panel-sash` |
| **하단 패널 최대화 · 좌·우 분할 (Oscilloscope + Watch & MMIO)** | 하단 패널 헤더의 `□`/`❐`로 최대화·복원하고, `◫ Split Watch`로 `Oscilloscope`와 `Watch & MMIO`를 좌·우 분할(`0.3~0.7` 드래그 조절)하여 파형 클릭 시 스냅샷 커서와 워치 값을 즉시 동기화함 | `toggleBottomPanelMaximize`, `toggleBottomPanelSplitWatch`, `setBottomPanelSplitRatio` |
| **오른쪽 사이드바 접기 · Edge 탭 복원** | `Testbed` 헤더의 `›` 버튼 또는 상단 HUD `Right` 토글로 오른쪽 사이드바를 접으면 우측 끝 세로 `Testbed` edge 탭이 표시되고, 클릭 시 복원됨 | `toggleRightSidebar`, `right-sidebar-edge-tab` |
| **상단 HUD 패널 토글 (`Left` / `Bottom` / `Right`)** | 상단 HUD 우측 토글 버튼(단색 패널 분할 SVG 아이콘 + 라벨)으로 왼쪽 사이드바·하단 패널·오른쪽 사이드바 표시 여부를 즉시 전환하고 레이아웃을 영속화함 | `toggleLeftSidebar`, `toggleBottomPanel`, `toggleRightSidebar` |
| **스냅샷 커서 (Read-Only Snapshot Cursor)** | 시뮬레이션 정지 상태에서 과거 사이클 시점을 선택해 해당 시점의 코드 줄·`Watch & MMIO` 값을 읽기 전용으로 조회하는 상태 (`Live Head`로 복귀) | `cursorSnapshot` |
| **잠금 슬롯 (Locked Slot)** | 커리큘럼 진행 전까지 단색 자물쇠 SVG 아이콘과 함께 비활성화(`is-locked`)된 UI 슬롯. 예: `Build Pipeline`, `Makefile`, `Oscilloscope`, `UART0`, `-O2` | `WorkbenchShell`, `ExplorerSidebar`, `DiagnosticsDrawer`, `BuildPipelineOverlay` |
| **모드 전환 (Lab & Code / Build Pipeline / Tech Tree & Cert)** | 상단 HUD의 3개 탭으로 작업 모드를 전환하는 상태. `lab`에서는 도킹 워크벤치가 표시되고, 나머지 두 모드에서는 풀스크린 오버레이가 열림 | `layout.activeMode` (`'lab' \| 'build_pipeline' \| 'tech_tree'`) |
| **인라인 용어 툴팁 · 팝오버 (InlineConceptText)** | 미션 브리핑·매뉴얼 본문·진단 카드에서 해금된 용어 첫 등장에 점선 밑줄을 표시하고, 호버 시 요약 툴팁, 클릭 시 쉬운 비유와 `Concepts & Help`/`관련 기술 문서` 딥링크 팝오버를 띄우는 인터랙션 (`Esc`/바깥 클릭/`×`로 닫힘) | `InlineConceptText.tsx`, `useDatasheetNavigation.ts` |
| **보조 창 분리 · 자동 복귀 (Auxiliary Window Pop-out)** | 에디터 탭 우클릭(`↗ 새 창으로 분리`)·드래그 아웃(뷰포트 바깥, `상단 HUD 바 (Top HUD)`, 또는 창 좌·우·하단 경계 임계 영역 진입 시 `↗ 놓으면 새 창으로 분리` 안내 배지 표시 후 드롭, 최대화 창 지원) 및 `Oscilloscope` 헤더의 `↗ 새 창으로 분리`로 별도 Electron 보조 창을 열고, 중복 분리 시 기존 창을 포커스하며, 보조 창 또는 마지막 탭을 닫으면 메인 도킹으로 자동 복귀하고 코드·브레이크포인트·파형·스냅샷 커서를 실시간 동기화함 | `AuxiliaryWindowManager.ts`, `AuxiliaryWindowView.tsx`, `PaneWorkspace.tsx`, `WorkbenchShell.tsx` |
| **탐색기 폴더 · 섹션 접기/펼치기 (Explorer Collapse/Expand)** | `CHARGE_CRAFT` 워크스페이스 섹션 헤더 및 개별 폴더(`▾`/`▸`) 클릭으로 하위 트리를 접거나 펼치고, 상단 툴바 `Collapse All`로 모든 열린 폴더를 일괄 접음 | `ExplorerSidebar.tsx`, `explorerTreeModel.ts`, `collapsedFolders`, `isWorkspaceExpanded` |
| **탐색기 컨텍스트 메뉴 · 키보드 탐색 (Explorer Context Menu & Keyboard Navigation)** | 폴더·파일·빈 영역 우클릭 시 대상 유형과 보호 여부에 따라 `New File`/`New Folder`/`Rename`/`Delete`/`Copy Path` 메뉴를 표시(바깥 클릭/`Esc` 닫힘)하며, 트리 포커스 상태에서 `↑`/`↓`/`←`/`→`/`Enter`/`F2`/`Delete`/`Escape`로 탐색·편집·삭제 모달을 제어함 | `ExplorerSidebar.tsx`, `explorerTreeModel.ts`, `contextMenu`, `selectedPath` |
| **탐색기 미저장 `●` · 진단 배지 버블업 (Explorer Status Badges & Bubbling)** | `dirtyPaths`에 포함된 파일 행 우측에 미저장 `●`을 표시(저장 시 즉시 제거)하고, `diagnostics`가 있는 파일 행에 심각도별 색상·건수 배지를 표시하며 모든 조상 폴더 행에 에러 우선 상태 점(dot)을 버블업함 | `ExplorerSidebar.tsx`, `explorerTreeModel.ts`, `dirtyPaths`, `diagnostics` |
| **탐색기 드래그 앤 드롭 파일·폴더 이동 (Explorer Drag & Drop Move)** | 비보호 파일 및 사용자 생성 하위 폴더를 `src/`·`include/` 및 하위 폴더로 드래그 앤 드롭 이동(유효 대상 폴더 `is-drop-target` 하이라이트)하며, `BuildConfig`·열린 에디터 탭·세션 빈 폴더·접힘 상태를 일괄 동기화함. 보호 대상(`src`, `include`, `src/main.c`, `Makefile`) 드래그와 루트·자기 자신·자기 하위 폴더 드롭 및 이름 충돌은 차단하고 인라인 에러(`.cc-tree-error`)를 표시함 | `ExplorerSidebar.tsx`, `explorerTreeModel.ts`, `WorkbenchShell.tsx`, `planExplorerMove`, `isValidExplorerDropTarget` |
| **테스트베드 PCB 신호 흐름 · Hi-Z 경고 (Signal Flow & Hi-Z Warning)** | 출력(`P0`/`P1`/`P2`) 및 입력(`P8`) 트레이스에 `driven` 시 방향성 연속 흐름(`MCU → 부품` / `AUX SW → MCU`)과 `LOW → HIGH` 단발 이동 펄스를 재생하고, `GPIO_DIR=0`·`GPIO_OUT=1`일 때 `Hi-Z!` 경고 배지 표시 및 LED/코일 구동을 차단함. `PAUSED`/스냅샷 커서에서는 연속 흐름을 일시정지(스텝 전환 시 단발 펄스만 재생)하며, 배속(`0.1x~5x`)에 따라 주기를 완만히 클램핑(`350ms~1400ms`)하고 `HARDFAULT` 시 MCU에 붉은 경고/`FAULT` 배지를 표시함 | `testbedBoardModel.ts`, `buildTestbedBoardViewModel`, `PinSignalState`, `McuVisualState` |
| **테스트베드 PCB 보드 직접 조작 · 호버 툴팁 (Board Direct AUX Toggle & Tooltip)** | 보드 위 `AUX SW (Pin 8)`(`pcb-part-aux-sw`) 클릭 또는 `Enter`/`Space` 키로 `AUX INPUT`을 직접 토글해 펌웨어 `GPIO_IN[8]` 및 `CONTACTOR COIL`과 록스텝 연동하며, MCU·4개 부품 호버/포커스 시 핀 번호와 MMIO 레지스터 비트 툴팁(`pcb-tooltip`)을 표시함 | `TestbedPcbBoard.tsx`, `onToggleAux`, `pcb-part-aux-sw`, `pcb-tooltip` |
| **자동·수동 업데이트 배너 및 미저장 확인 가드 (App Update UI & Dirty Guard)** | 타이틀바 `Help > 업데이트 확인…` 메뉴 클릭 시 수동 업데이트 확인을 트리거해 `UpdateBanner`를 즉시 표시함. 백그라운드 자동 확인(`source: 'auto'`) 진행 중(`checking`/`available`/`downloading`)에는 메뉴 항목이 비활성화(`업데이트 확인 중…`/`업데이트 다운로드 준비 중…`/`업데이트 다운로드 중… (N%)`)되고 하단 `StatusBar` 우측에 진행 인디케이터가 표시되며, `downloaded` 상태에서는 `업데이트 설치 준비됨 (배너 열기)`로 전환되어 닫힌 배너를 다시 열 수 있음. `UpdateBanner`는 자동 확인 시 `downloaded`에만 노출되며, `지금 재시작하여 설치` 클릭 시 `dirtyPaths`가 비어 있지 않으면 `미저장 파일 확인` 모달(`취소`/`재시작하여 설치`)로 사용자 확인을 거친 뒤 설치를 진행함(설치 준비 중에는 `설치 준비 중…` 라벨과 함께 중복 클릭을 차단하며, 거절·취소 시 재시도 가능 상태로 복구됨) | `TitleBar.tsx`, `UpdateBanner.tsx`, `StatusBar.tsx`, `WorkbenchShell.tsx`, `shouldShowUpdateBanner`, `dirtyPaths`, `isInstallingUpdate` |
| **Stage 0-1 스포트라이트 워크스루 (Spotlight Walkthrough)** | Stage `0-1` 활성(미클리어) 시 `welcome` 오리엔테이션 카드부터 시작해 7단계(`inspect-target-led` → `read-briefing` → `open-gpio-doc` → `inspect-gpio-pin1` → `write-pin1-code` → `run-sandbox` → `submit-verify`)를 대상 요소 클릭·완료 상태에 따라 자동 전이하며, `← 이전`(Step 0에서 `welcome` 복귀 포함), `다음 →`, `투어 숨기기` 및 상단 HUD `스포트라이트 가이드 다시 켜기`(직전 `phase`/단계 재개)를 지원함. 중첩 스크롤 컨테이너 `scroll` 캡처 추적으로 트랜지션 지연 없이(`.is-scrolling`) 컷아웃·말풍선 좌표를 실시간 재계산하고, 경계 걸침(`clipped`) 시 컨테이너 내부로 클리핑하며, 완전 이탈(`out-of-bounds`) 시 컷아웃을 숨기고 `[↓ 하이라이트된 위치로 이동]` 복귀 버튼을 제공함(단계 진입 시 가려진 대상 자동 스크롤 포함). Step 4(`inspect-gpio-pin1`)·Step 5(`write-pin1-code`)에서는 `[◫ 코드와 나란히 보기]` / `[◫ 단일 탭으로 합치기]` 토글로 좌측 `src/main.c` + 우측 `mcu-gpio` 2패인 분할·병합을 전환하고, 분할 상태에서 Step 4→5 이동 시 보조 패인 데이터시트를 유지한 채 `primary` 패인 포커스로 전환함 (`1-1` 이상에서는 자동 표시되지 않음) | `SpotlightOverlay.tsx`, `spotlightWalkthroughModel.ts`, `WorkbenchShell.tsx`, `spotlightState`, `computeClippedSpotlightRect`, `openSideBySideEditorTabs`, `mergeEditorPanesSelectingTab` |
| **홈 화면 진입 · 비파괴 새로 시작 · 세이브 전환 · 인게임 복귀 (Home Screen, Multi-Save Switching & Return-to-Home Teardown)** | 메인 앱 시작 시 `HomeScreen`(`D2`)을 우선 노출(보조 창 URL 제외)하고 `이어하기`로 최근 정상 세이브의 `TechTreeOverlay`(`activeStageId` 자동 선택·스크롤)로 진입함. `새로 시작`은 기존 세이브를 덮어쓰지 않고(세이브 존재 시 `새 세이브 시작` 모달에서 이름 검증 후 `createSave`) 새 세이브의 `Stage 0-1` 테크 트리로 진입하며, `세이브 관리` 모달에서 불러오기·이름 변경·복제·삭제 확인·세이브별 ZIP 내보내기·ZIP에서 새 세이브로 가져오기 및 `'future_version'`/`'corrupt'` 격리(삭제만 허용)를 제공함. 인게임 테크 트리의 `.zip 백업 가져오기`는 `ZIP 가져오기 확인` 모달(`overwrite`/`new`/`취소`)로 분기해 실수로 인한 덮어쓰기를 방지함. 인게임에서 타이틀바 `File > 홈 화면으로` 또는 테크 트리 `[← 홈 화면]` 클릭 시 대기 중인 디바운스 자동 저장 즉시 플러시(`dirtyPaths` 해소), 시뮬레이션 정지(`reset`), 열린 모든 보조 창 닫기 및 메인 도킹 탭 복귀(`closeAllAuxiliaryWindows`)를 수행한 뒤 최신 세이브 목록·진행도 바·요약이 반영된 `HomeScreen`으로 전환하고, 다른 세이브 전환 시 임시 세션 상태(`dirtyPaths`, 빌드 캐시, 시뮬레이션, 보조 창)를 초기화해 교차 오염을 차단함 | `HomeScreen.tsx`, `SaveManagerModal.tsx`, `useSaveManager.ts`, `WorkbenchShell.tsx`, `TechTreeOverlay.tsx`, `zipDownload.ts`, `handleReturnToHome`, `handleStartNewGameFromHome`, `handleLoadSaveFromManager`, `exportSaveZipFromManager`, `importSaveZipFromManager`, `handleConfirmImportZip`, `closeAllAuxiliaryWindows`, `MainSurfaceScreen` (`'home' \| 'workbench'`) |
| **Verify 인라인 결과 카드 · 클리어 모달 수명주기 (Verify Feedback Lifecycle)** | `Verify` 시작 시 이전 피드백을 비우고(`null`), 통과(`PASS`)·시나리오 실패(`FAIL`)·빌드 오류(`BUILD ERROR`) 결과를 `Testbed` 인라인 카드에 반영함. `PASS`일 때마다(최초·재통과 포함) `VerifyClearModal`(`isModalOpen`)을 함께 열며, `계속 코드 보기`/`×`/백드롭/`Escape`로 모달을 닫아도 인라인 카드는 유지됨. 코드 수정 시 카드를 유지한 채 `코드 수정됨 · 재검증 필요`(`isStale`) 배지를 표시하고, `×` 닫기(`isInlineDismissed`) 또는 스테이지 전환 시 초기화(`null`)하며, `recommendNextStage`로 다음 메인 미클리어 스테이지 이동 CTA를 제공함. 또한 `PASS` 직후 백그라운드 누적 회귀 재검증(`recheckCh1Stages`~`recheckCh4Stages`)에서 `needs_reverify`가 감지되면 현재 활성 스테이지·실행 시퀀스(`verifyRunSeqRef`)가 일치할 때만 `regressedStageIds`를 병합해 모달과 인라인 `PASS` 카드 양쪽에 회귀 경고 배너를 실시간 반영하며, 스테이지 전환 후 뒤늦게 도착한 이전 재검증 응답은 무시해 새 스테이지 상태를 오염시키지 않음 | `verifyFeedbackModel.ts`, `VerifyClearModal.tsx`, `VerifyRegressionBanner.tsx`, `TestbedStage.tsx`, `WorkbenchShell.tsx`, `applyVerificationResult`, `applyVerifyBuildError`, `markVerifyFeedbackStale`, `dismissVerifyFeedbackModal`, `extractRegressedStageIds`, `mergeVerifyRegressions`, `recommendNextStage` |
| **스테이지 목표 다이얼로그 수명주기 (Stage Goal Dialog Lifecycle)** | 테크 트리 노드 선택/더블클릭 및 `VerifyClearModal`·인라인 `VerifyFeedbackCard`·`VerifyRegressionBanner`의 스테이지 이동(`handleSelectStage`)으로 `1-1` ~ `ch5-cert` 진입 시(클리어 재진입 포함) `StageGoalDialog`를 자동 표시하며, `0-1` 진입 시에는 열지 않고 기존 `SpotlightOverlay`만 유지함. `activeMode !== 'lab'` 전환, 세이브 전환(`resetTransientSessionState`), 홈 화면 복귀(`handleReturnToHome`), `Verify` 실행 시 열려 있던 다이얼로그를 닫아 `Build Pipeline`·`Tech Tree & Cert`에서 `Lab & Code`로 단순 복귀할 때 재오픈되지 않으며 `VerifyClearModal`과도 충돌하지 않음 | `StageGoalDialog.tsx`, `stageGoalDialogModel.ts`, `WorkbenchShell.tsx`, `stageGoalDialogState`, `openStageGoalDialog`, `closeStageGoalDialog`, `handleSelectStage` |
