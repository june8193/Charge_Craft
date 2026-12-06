# Spec: 커스텀 타이틀바 메뉴바 및 앱 업데이트 UX 개선

## Problem Statement (문제 정의)

1. **백그라운드 업데이트 확인/다운로드 중 수동 확인 시 반응이 보이지 않는 문제**: 앱 시작 시 자동 업데이트(`source: 'auto'`)가 백그라운드에서 `checking` 또는 `downloading` 중일 때, 사용자가 수동으로 업데이트 확인을 눌러도 `source`가 `'manual'`로 승격되지 않아 상단 업데이트 배너가 열리지 않습니다. 사용자는 아무 반응이 없다고 느끼고, 이후 앱을 종료할 때(`autoInstallOnAppQuit`) 조용히 업데이트가 설치되는 혼란이 발생합니다.
2. **설치 진행 창 부재 및 중복 클릭 방지 미흡**: `quitAndInstall`이 무음(`isSilent = true`)으로 동작해 Windows NSIS 설치 진행 창이 보이지 않으며, `지금 재시작하여 설치` 버튼 클릭 후 설치 준비 중 상태(`isInstalling`)가 없어 재시작 직전 피드백이 부족합니다.
3. **창 크롬 및 메뉴/버전 배치 불일치**: 상단 HUD 바에 `↻ 업데이트 확인` 버튼이 별도로 자리 잡고 하단 상태바 우측에 버전(`vX.Y.Z`)이 분리되어 있어, 데스크톱 앱으로서 앱 타이틀·버전·애플리케이션 메뉴(`File`, `Help`)가 최상단 타이틀바로 통합되어 있지 않습니다.

## Solution (해결 방안)

1. **최상단 32px 커스텀 타이틀바 및 간결한 메뉴바 도입**: 메인 창과 보조 창에 `titleBarStyle: 'hidden'`과 Windows `titleBarOverlay`(다크 테마 32px) / macOS `trafficLightPosition`을 적용하고, 드래그 가능한 32px `TitleBar`를 배치합니다.
   - 메인 창: 좌측 `File`(`종료`) / `Help`(`Docs & Help`, `업데이트 확인…`, `버전 정보`) 드롭다운 메뉴바 + 중앙 `Charge Craft vX.Y.Z` 타이틀·버전 + 우측 OS 창 제어 버튼 영역.
   - 보조 창: 메뉴 없이 동일한 32px 커스텀 타이틀바(`Charge Craft vX.Y.Z — {대상}`)로 창 크롬을 통일합니다.
2. **백그라운드/수동 업데이트 상태 피드백 일원화**:
   - 백그라운드(`auto`) `checking` / `available` / `downloading` 중에는 `Help > 업데이트 확인…` 메뉴 항목을 비활성화하고 진행 라벨(`업데이트 확인 중…` / `업데이트 다운로드 중… (N%)`)을 표시하며, 하단 상태바 우측에 작은 진행 인디케이터를 노출합니다.
   - 수동 클릭 시에는 즉시 `UpdateBanner`를 열어 확인·다운로드 진행률(`N%`)을 표시하고, 백그라운드 진행 중 수동 호출이 발생하더라도 `source`를 `'manual'`로 승격해 배너가 누락되지 않도록 보장합니다.
3. **설치 진행 창 노출 및 기존 HUD/상태바 정리**:
   - `quitAndInstall(false, true)`로 전환해 Windows NSIS 설치 진행 창이 보이도록 하고, 배너 버튼에 `isInstalling`(`설치 준비 중…`) 비활성화 상태를 추가합니다.
   - 상단 HUD 바의 기존 `↻ 업데이트 확인` 버튼(`Update` 배지 포함)과 하단 상태바 우측의 `vX.Y.Z` 버전 표시를 제거합니다.

## User Stories (사용자 스토리)

1. As a user, I want to see the app name and version (`Charge Craft vX.Y.Z`) centered in a custom 32px title bar and drag or control the window, so that the desktop app chrome feels clean and unified.
2. As a user, I want `File > 종료`, `Help > Docs & Help`, and `Help > 버전 정보` dropdown menus in the top title bar with keyboard navigation, so that core app actions are easy to discover and operate.
3. As a user, I want the `Help > 업데이트 확인…` menu item to be disabled with a progress label and a compact indicator shown in the bottom status bar during background checking/downloading, so that I know an update check or download is already in progress without opening a banner prematurely.
4. As a user, I want `UpdateBanner` to appear immediately with real-time progress (`다운로드 중… (N%)`) when I manually trigger `Help > 업데이트 확인…`, so that I get instant visual feedback.
5. As a user, I want to re-open a dismissed update-ready banner via `Help > 업데이트 설치 준비됨 (배너 열기)`, so that I can still trigger installation after choosing `나중에` or closing the banner.
6. As a user, I want the install button to show `설치 준비 중…` while disabled and the Windows NSIS installer progress window (`isSilent = false`) to appear upon clicking `지금 재시작하여 설치`, so that I can clearly observe the update installation and restart.
7. As a user, I want popped-out auxiliary windows (code/doc/oscilloscope) to share the same 32px custom title bar without menus, so that every window in Charge Craft has consistent window chrome.

## Implementation Decisions (구현 결정사항)

- **창 크롬 정책**:
  - 메인 창과 보조 창 모두 `titleBarStyle: 'hidden'`, Windows `titleBarOverlay`(다크 테마 `#141417` 배경, `#d4d4d8` 심볼, `height: 32`), macOS `trafficLightPosition`을 적용합니다.
  - 기존 단축키 차단(DevTools/리로드) 및 확대/축소(`Ctrl+`/`-`/`0`), 전체화면(`F11`) 정책은 그대로 유지합니다.
- **앱 메뉴 IPC 계약**:
  - `APP_QUIT`: 메인 프로세스 앱 종료(`app.quit()`)를 호출합니다.
  - `APP_SHOW_VERSION`: 앱 버전 및 런타임 버전(Electron, Chromium, Node.js)을 표시하는 네이티브 정보 다이얼로그를 엽니다.
- **`TitleBar` 공개 인터페이스 및 인터랙션**:
  - Props: `title`, `menus?`, `isMacOS?`.
  - 메뉴 항목 모델: `kind: 'item' | 'separator'`, `disabled?: boolean`, `shortcut?`, `onSelect`.
  - 마우스 클릭 열기/닫기, 열린 상태에서 다른 메뉴 호버 전환, 외부 포인터 다운·창 블러 시 닫힘, 키보드 탐색(`ArrowLeft` / `ArrowRight` / `ArrowUp` / `ArrowDown` / `Enter` / `Space` / `Escape`)을 지원하며 `disabled` 항목은 선택·실행되지 않습니다.
- **프로토타입(`update-titlebar-prototype.html`)에서 확정된 `Help > 업데이트 확인…` 상태 매핑**:
  - `checking` → `disabled: true`, 라벨 `업데이트 확인 중…`
  - `available` → `disabled: true`, 라벨 `업데이트 다운로드 준비 중…`
  - `downloading` → `disabled: true`, 라벨 `업데이트 다운로드 중… (N%)`
  - `downloaded` → `disabled: false`, 라벨 `업데이트 설치 준비됨 (배너 열기)`
  - 그 외 (`idle`, `up-to-date`, `error`, `unsupported`) → `disabled: false`, 라벨 `업데이트 확인…`
- **자동 업데이트 상태 머신 & 배너·상태바 규칙**:
  - `AutoUpdateService.checkForUpdates('manual')`: `checking`, `available`, `downloading` 상태에서 호출되더라도 `activeSource`를 `'manual'`로 승격하고 최신 상태를 즉시 재발행해 배너가 표시되도록 합니다.
  - `AutoUpdateService.quitAndInstall()`: `updater.quitAndInstall(false, true)`를 호출해 NSIS 설치 진행 창이 노출되도록 합니다.
  - `UpdateBanner`: `isInstalling?: boolean` prop을 추가해 설치 진행 중 버튼(`지금 재시작하여 설치`, `나중에`)을 비활성화하고 `설치 준비 중…` 라벨을 표시합니다. 미저장 파일 확인 모달에서 취소하거나 설치가 거절되면 `isInstalling`을 `false`로 복구합니다.
  - `StatusBar`: 기존 우측 `vX.Y.Z` 버전 라벨을 제거하고, `updateStatus.source === 'auto'`이면서 `checking` / `available` / `downloading`일 때만 우측 끝에 진행 인디케이터를 표시합니다.
  - `Top HUD`: 기존 우측 `↻ 업데이트 확인` 버튼 및 `Update` 배지를 제거합니다.
- **UI 용어 사전 동기화**: UI 변경 완료 시 UI 용어 사전 문서를 동일 작업 내에서 최신화합니다.

## Testing Decisions (테스트 결정사항)

- **검증 기준**: 내부 구현 세부사항이 아니라 IPC 계약, 상태 전이 결과, 사용자 관점의 DOM·상호작용 동작을 검증합니다.
- **사전 합의된 테스트 심(Pre-agreed Seams)**:
  - `AutoUpdateService` 공개 상태 머신 인터페이스 (`checkForUpdates`, `quitAndInstall`, `onStatusChange`):
    - Catches: 자동/수동 상태 전이, 백그라운드 진행 중 수동 호출 시 `source: 'manual'` 승격, `quitAndInstall(false, true)` 인자 및 미저장 가드 거절 흐름 회귀.
    - Misses: 실제 GitHub Releases 네트워크 통신 및 Windows NSIS 바이너리 실행.
  - 창 크롬 정책 및 앱 메뉴 IPC 핸들러 공개 계약 (`windowChrome` 옵션 빌더, IPC 채널/preload 계약):
    - Catches: `titleBarStyle: 'hidden'`·`titleBarOverlay` 설정 누락, `APP_QUIT`·`APP_SHOW_VERSION` 핸들러 및 preload 브리지 불일치.
    - Misses: 실제 OS 네이티브 창 드래그(`-webkit-app-region: drag`) 및 Windows `titleBarOverlay` 픽셀 렌더링.
  - 렌더러 공개 상호작용 테스트 (`TitleBar`, `UpdateBanner`, `StatusBar`, `WorkbenchShell`, `AuxiliaryWindowView` via Testing Library + jsdom):
    - Catches: `File`/`Help` 드롭다운 열기·닫기·키보드 탐색·`disabled` 항목 클릭 차단, 백그라운드 중 메뉴 비활성화 및 상태바 인디케이터 노출, 수동 클릭 시 배너 즉시 표시·`isInstalling` 중복 클릭 방지, 상단 HUD 업데이트 버튼 및 하단 상태바 버전 제거 회귀, 보조 창 타이틀바 표시.
    - Misses: 실제 CSS 시각 배치 및 Electron 멀티 창 OS 포커스 전환.
- **참고할 기존 테스트 패턴(Prior art)**: 기존 main 프로세스 단위 테스트(`AutoUpdateService`, `windowChrome`, `updateIpcContract`) 및 renderer 컴포넌트 테스트(`UpdateBanner`, `StatusBar`).

## Out of Scope (범위 제외 사항)

- `View`, `Edit` 등 추가 애플리케이션 메뉴 그룹 확장
- 다크/라이트 테마 전환 기능 (Charge Craft는 다크 테마 고정)
- 자동 업데이트 빌드·릴리즈 배포 파이프라인(`electron-builder` / GitHub Releases 워크플로우) 변경

## Further Notes (기타 참고사항)

- Electron 데스크톱 전용 구조(ADR-0007) 및 도킹 워크벤치 + 보조 분리 창 아키텍처(ADR-0008)를 준수합니다.
