# Spec: Electron 런타임 스모크 E2E 및 블라인드 AI 플레이테스트 인프라

## Problem Statement (문제 정의)

1. **인프로세스(`jsdom`) 테스트가 포착하지 못하는 실제 Electron 런타임 사각지대**: 현재 단위 테스트와 기존 E2E 스위트는 Node + `jsdom` 환경에서 인메모리 브리지와 인프로세스 시뮬레이션 폴백으로 동작합니다. 이 때문에 샌드박스 Preload(`contextBridge`) 마운트, 프로덕션 정적 번들(`file://`) 위의 `Simulation Worker` 로딩 및 실시간 프레임 통신, 멀티 `BrowserWindow` 보조 창(Pop-out) 쿼리 라우팅·상태 동기화·도킹 복귀, 실제 DOM 픽셀 좌표(`getBoundingClientRect`)에 의존하는 `SpotlightOverlay` 컷아웃 및 `ResizeSash` 드래그, 앱 종료·재기동 간 로컬 디스크(`LocalFsStorage`) 세이브 영속성 회귀를 자동으로 검출하지 못합니다.
2. **학습자 관점의 콘텐츠 자족성 및 시각·동선 플레이테스트 수단 부재**: 새로운 스테이지나 온보딩·데이터시트를 다듬을 때, 정답 코드를 모르는 실제 학습자 시점에서 인게임 정보(`StageGoalDialog`, 미션 브리핑, `Reference Manual`, `VerifyFeedbackCard`, `DiagnosticsDrawer` 진단 메시지)만으로 목표를 파악하고 오답에서 복구해 클리어할 수 있는지, 그리고 실제 렌더링된 화면에서 말풍선 가림·텍스트 밀도·창 왕복 피로도가 어떠한지 AI가 직접 플레이하며 평가할 인프라가 없습니다.

## Solution (해결 방안)

1. **격리·백그라운드 Electron 런타임 Seam 및 전 스테이지 진입 시드 빌더 도입**:
   - 실제 사용자의 로컬 세이브 데이터와 Chromium 프로필 잠금을 절대 침범하지 않도록 격리된 `userData` 지정 계약을 도입하고, 작업 중인 데스크톱 포커스를 빼앗지 않으면서 `requestAnimationFrame`(60fps 시뮬레이션·파형)과 PNG 스크린샷 캡처는 정상 작동하는 비간섭 백그라운드 창 모드를 기본 지원합니다(실시간 관전용 `--headed` 전환 가능).
   - 전 플레이 가능 스테이지(튜토리얼 `0-1`, 메인 20개 스테이지, 보너스 `b1`~`b3` 포함 25개 스테이지) 중 원하는 지점의 진입 직전 상태를 격리 저장소에 즉시 구성하는 테스트 전용 스테이지 진입 시드 빌더를 제공합니다.
2. **얇은 Playwright Electron 스모크 E2E 스위트(`test:electron`) 및 릴리즈 게이트 편입**:
   - 핵심 런타임 경계 5가지(부팅·Preload·스포트라이트 픽셀 좌표·스크린샷, 실제 빌드 + `Simulation Worker` + `Verify` 통과, 보조 창 멀티 `BrowserWindow` 왕복, 재기동 디스크 세이브 영속성, `ResizeSash` 포인터 드래그)만 빠르고 결정론적으로 검증하는 스모크 스위트를 구축하고, 로컬 릴리즈 절차와 배포 CI 워크플로우의 필수 검증 단계로 편입합니다.
3. **로컬 플레이테스트 제어 데몬·CLI 및 블라인드 AI 플레이테스트 스킬(`playtest-charge-craft`) 구축**:
   - 격리된 Electron 앱을 띄워 두고 초경량 CLI 명령으로 실제 포인터·키보드 UI 조작, 순번 PNG 스크린샷 캡처, 스포일러 없는 플레이어 가시 UI 스냅샷(및 레이아웃 이상 경고) 추출을 수행하는 로컬 데몬·CLI를 제공합니다.
   - 소스코드·정답 픽스처·내부 문서 열람이 차단된 블라인드 서브에이전트가 화면과 스크린샷만 보고 플레이하며, 의도적인 초보자 오답 1회 제출·복구까지 점검해 5축 콘텐츠·UI 평가 리포트 아티팩트를 산출하는 전용 스킬을 정의합니다.

## User Stories (사용자 스토리)

1. As a developer, I want Electron E2E tests and AI playtest sessions to run against an isolated `userData` directory without background auto-update checks or OS window focus stealing by default, so that running tests never corrupts my personal Charge Craft saves or interrupts my active desktop work.
2. As a developer, I want an optional `--headed` mode when launching Electron tests or AI playtest sessions, so that I can visually watch the AI or test interact with the live application window whenever needed.
3. As a developer, I want a stage-entry seed builder that prepares an isolated `SaveManifestV4` save profile right at the entry of any target stage (`0-1` through `ch5-cert`, including bonus stages) with prior stages cleared and cumulative `Firmware Module` code in place, so that mid- and late-campaign stages can be tested or playtested immediately without replaying from `0-1`.
4. As a maintainer releasing Charge Craft, I want a concise Playwright Electron smoke suite covering preload mounting, `Simulation Worker` execution, `Verify` clear flow, multi-window auxiliary pop-out round-trips, disk save persistence across restarts, and real pixel layout resizing wired into the release verification gate, so that desktop runtime regressions are caught before shipping an installer.
5. As an AI playtest agent, I want fast CLI commands (`start`, `observe`, `click`, `hover`, `press`, `drag`, `edit`, `stop`) that perform real pointer/keyboard interactions on the live Electron GUI, capture chronological PNG screenshots, and report only player-visible DOM text/states plus layout anomaly warnings, so that I experience the exact UI constraints and information available to a human player.
6. As a game designer, I want a `playtest-charge-craft` skill that spawns a context-isolated blind subagent forbidden from reading repository source files, requires testing at least one plausible beginner mistake per stage to evaluate failure feedback recovery, and produces a screenshot-backed 5-axis critique artifact before any backlog ticket or code change is made, so that I get authentic learner-perspective feedback on stage content and UX.

## Implementation Decisions (구현 결정사항)

- **Electron 런타임 격리 및 백그라운드 창 계약**:
  - 환경변수 기반 런타임 옵션 해석 계약:
    ```ts
    interface ElectronRuntimeOptions {
      customUserDataDir: string | null;
      storageRoot: string;
      disableAutoUpdate: boolean;
      headlessWindow: boolean;
    }
    ```
  - `customUserDataDir`가 지정되면 `app.whenReady()` 이전에 Electron `userData` 경로를 오버라이드해 Chromium 프로필·캐시 잠금과 `LocalFsStorage` 워크스페이스 루트(`<userData>/workspace`)를 동시에 격리합니다.
  - `disableAutoUpdate`가 활성화되면 시작 시 자동 업데이트 조회를 건너뜁니다.
  - `headlessWindow`가 활성화(기본 테스트/플레이테스트 모드)되면 메인 창과 보조 창 모두 화면 비노출·작업 표시줄 숨김·포커스 비탈취(`showInactive`) 및 백그라운드 렌더링 스로틀링 해제를 적용하여, `requestAnimationFrame` 루프와 CDP 기반 PNG 스크린샷 캡처는 정상 동작하면서 데스크톱 화면과 포커스를 방해하지 않도록 합니다. 또한 `AuxiliaryWindowManager`에서 기존 보조 창을 재사용할 때도 `headless` 모드에서는 `show()`/`focus()` 호출을 생략합니다.
- **스테이지 진입 시드 빌더 불변식**:
  - 누적 골든 펌웨어 시드 모듈은 프로덕션 앱 번들에 포함되지 않도록 테스트 픽스처 계층에만 배치하며, 기존 전 스테이지 골든 회귀 테스트와 단일 원천으로 공유합니다.
  - 임의의 목표 스테이지 시딩 시:
    - `0-1`은 신규 캠페인 초기 진입 상태로 구성합니다.
    - `1-1` 이후 스테이지는 캠페인 순서상 선행 스테이지들을 현재 시나리오 리비전 기준 `cleared`로 기록하고, 직전 선행 스테이지의 누적 골든 `Firmware Module` 파일들 위에 목표 스테이지의 스타터 파일 주입과 `Makefile` 보정만 수행한 뒤 `activeStageId`를 목표 스테이지(미클리어 상태)로 설정하여 `SaveManifestV4` 규격으로 저장합니다.
- **Playwright Electron 스모크 스위트 구성 및 스크립트 분리**:
  - 기존 워크스페이스의 Electron 바이너리를 직접 구동하여 별도 브라우저 바이너리 다운로드 없이 실행합니다.
  - 평소 빠른 TDD 루프(`test`, `test:e2e`, `test:all`)와 분리된 전용 스크립트(`test:electron`)로 구성하되, 로컬 릴리즈 검증 절차와 배포 CI 워크플로우에서는 프로덕션 빌드 직후 필수 게이트로 실행합니다.
- **플레이어 가시 정보 전용 관측기(Zero-Spoiler UI Observer) 및 에디터 상호작용**:
  - CodeMirror 6의 뷰포트 가상화로 인해 긴 소스 파일의 화면 밖 줄이 DOM 텍스트에서 생략되지 않도록, 에디터 호스트 컨테이너에 비시각적 에디터 뷰 참조를 연결해 관측기가 전체 문서 버퍼를 정확히 읽을 수 있게 합니다(시각적 UI 요소·라벨·상태 변경이 없으므로 UI 용어 사전 변경 대상 아님).
  - 반면 코드 편집(`edit`) 명령은 반드시 실제 에디터 컨텐츠 영역 클릭(열려 있는 `StageGoalDialog`나 오버레이가 가리고 있으면 실제 유저처럼 포인터 인터셉트 실패 발생) 및 입력/붙여넣기 UI 이벤트를 거쳐 상태 변경과 자동 저장이 트리거되도록 합니다.
  - `observe` 결과에는 현재 화면(`home`/`workbench`), 상단 HUD 모드, 상태바 수치, 열린 모달/스포트라이트 전문, 좌측 사이드바(`Explorer`, 미션 브리핑, `Docs & Help`) 가시 본문, 중앙 에디터 탭·전체 코드·인라인 진단, 우측 `TestbedStage`(MCU 상태·클럭·LED/핀·전압·결함·`VerifyFeedbackCard`), 하단 패널(`DiagnosticsDrawer`, `UART0`, `Oscilloscope`) 및 **자동 레이아웃 이상 경고**(뷰포트 밖 잘림, `0x0` 크기 요소, 스포트라이트 컷아웃과 타겟 요소 좌표 불일치)만 포함하며, 내부 커리큘럼 정의나 채점 기대값은 일절 포함하지 않습니다.
- **초경량 플레이테스트 데몬·CLI 및 임시 파일 격리**:
  - 매 조작 명령마다 무거운 번들러 부팅 지연이 발생하지 않도록, 세션 `start` 시 로컬 루프백(`127.0.0.1`) HTTP 제어 데몬을 기동하고 이후 조작 명령(`observe`, `click`, `hover`, `press`, `drag`, `edit`, `stop`)은 표준 Node HTTP 요청으로 수십 ms 내에 응답받도록 구성합니다.
  - 모든 세션 임시 데이터·스크린샷(`.playtest/`)과 Playwright 실행 산출물(`test-results/`, `playwright-report/`)은 `.gitignore`에 등록해 저장소 오염을 차단합니다.
- **블라인드 플레이테스트 스킬(`playtest-charge-craft`) 프로토콜**:
  - 반드시 현재 작업 컨텍스트와 분리된 새 서브에이전트를 기동해 실행하며, 서브에이전트에게 레포 내 소스코드·테스트 픽스처·도메인/백로그 문서 읽기 금지를 강제합니다.
  - 서브에이전트는 주요 화면 전환마다 캡처된 PNG 스크린샷을 멀티모달로 직접 열람해 시각 레이아웃을 함께 점검하고, 최종 정답 제출 전 최소 1회 초보자가 범하기 쉬운 오답을 제출해 `VerifyFeedbackCard`·진단 메시지·`Reference Manual` 딥링크의 복구 유도력을 검증합니다.
  - 결과물은 스크린샷이 임베드된 5축(① 목표·브리핑 명확성 ② 데이터시트·개념 탐색성 ③ 오답·진단 피드백 유용성 ④ 테스트베드·시각 연출 직관성 ⑤ UI 동선·레이아웃 이슈) 평가 아티팩트로 보고하며, 사용자 승인 전에는 코드나 백로그를 자동 수정하지 않습니다.

## Testing Decisions (테스트 결정사항)

- **검증 기준**: 내부 구현 세부사항이 아닌 프로세스·파일시스템·DOM·멀티 윈도우·CLI 경계에서의 외부 관찰 동작을 검증합니다.
- **사전 합의된 테스트 심(Pre-agreed Seams)**:
  - **Electron 런타임 옵션 해석기 및 `AuxiliaryWindowManager` 공개 인터페이스**:
    - Catches: 격리 `userData`·저장소 경로 정규화 오류, 자동 업데이트 비활성화 플래그 누락, `headless` 모드 창 옵션 누락 및 보조 창 재사용 시 OS 포커스 탈취(`show`/`focus` 호출) 회귀.
    - Misses: 실제 Electron 프로세스 기동 및 Chromium 창 합성기 픽셀 렌더링.
  - **스테이지 진입 시드 빌더 ↔ `WorkspaceService` + `LocalFsStorage` 공개 계약**:
    - Catches: 임의 목표 스테이지 시딩 시 선행 스테이지 `cleared` 진행도 누락, 직전 누적 `Firmware Module` 및 대상 스테이지 스타터 파일/`Makefile` 병합 오류, `SaveManifestV4` 디스크 직렬화·재로드 불일치 및 기존 25개 스테이지 골든 회귀 깨짐.
    - Misses: 실제 Electron `HomeScreen`에서의 세이브 요약 렌더링 및 진입 모달 전환.
  - **실제 Electron 앱 프로세스 경계 (`Playwright _electron` ↔ 프로덕션 빌드 산출물)**:
    - Catches: 샌드박스 Preload 브리지 마운트 실패, `file://` 번들 환경의 `Simulation Worker` 구동·프레임 수신 실패, 네이티브 `clang`/`ld.lld` 사이드카 IPC 빌드 실패, 멀티 `BrowserWindow` 보조 창 쿼리 라우팅·동기화·도킹 복귀 실패, `getBoundingClientRect` 기반 스포트라이트·리사이즈 새시 실제 좌표 깨짐, 재기동 간 디스크 영속성 유실, 백그라운드 PNG 스크린샷 캡처 실패.
    - Misses: 패키징된 Windows NSIS 설치 마법사 실행 및 원격 GitHub Releases 네트워크 통신.
  - **플레이테스트 UI 관측기 및 로컬 데몬·CLI 명령 왕복 계약**:
    - Catches: 내부 정답/채점 데이터 유출, CodeMirror 뷰포트 가상화로 인한 긴 코드 읽기 잘림, 모달/말풍선 뷰포트 이탈 및 `0x0` 레이아웃 이상 감지 누락, 모달에 가려진 UI 클릭 우회, 데몬 시작·조작·스크린샷 저장·종료 수명주기 오류.
    - Misses: 브리핑·데이터시트·실패 피드백 문구의 학습자 체감 친절도(티켓 `05`의 블라인드 서브에이전트 실전 플레이로 검증).
- **참고할 기존 테스트 패턴(Prior art)**: 기존 전 스테이지 골든 펌웨어 회귀 테스트, `AuxiliaryWindowManager` 및 `LocalFsStorage` 단위 테스트, 렌더러 `Verify` 워크플로우 통합 테스트.

## Out of Scope (범위 제외 사항)

- 기존 Vitest 스위트에서 이미 검증 중인 전 25개 스테이지 채점·에뮬레이션 도메인 로직의 Playwright 중복 테스트화
- Windows NSIS 인스톨러 마법사 UI 자체에 대한 OS 데스크톱 자동화
- 실제 GitHub Releases 원격 서버를 대상으로 한 라이브 자동 업데이트 다운로드 테스트
- 플레이테스트 리포트에서 도출된 게임 콘텐츠/UI 개선안의 무승인 자동 코드 반영

## Further Notes (기타 참고사항)

- 지속형 단일 펌웨어 워크스페이스([ADR-0002](../../docs/adr/0002-persistent-firmware-workspace-and-two-tier-grading-seam.md)), Electron 데스크톱 단독 타겟 및 네이티브 LLVM 사이드카([ADR-0007](../../docs/adr/0007-desktop-only-electron-and-native-llvm-sidecar.md)), VS Code 도킹 워크벤치 및 Electron 보조 창([ADR-0008](../../docs/adr/0008-vscode-docked-workbench-and-auxiliary-popout-windows.md)), 세이브별 디렉토리 `SaveManifestV4` 저장 구조([ADR-0010](../../docs/adr/0010-multi-save-directory-storage-and-declarative-migration.md))를 준수합니다.
