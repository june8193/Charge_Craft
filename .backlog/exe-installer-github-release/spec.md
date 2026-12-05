# Spec: Windows NSIS 설치파일 패키징, GitHub 자동 릴리즈 및 자동 업데이트

## Problem Statement (문제 정의)

현재 Charge Craft는 Windows 패키징 시 실행 폴더(`dir` 타겟)만 생성하므로 사용자가 설치 경로 선택, 바탕화면/시작메뉴 바로가기 생성, 제어판 앱 제거 등 표준 Windows 설치파일(`.exe`) 경험을 제공받지 못한다. 또한 `release-charge-craft` 스킬은 `master` 브랜치 푸시까지만 수행하고 있어 GitHub Releases 생성 및 설치파일 업로드가 수동 작업으로 남아 있으며, 배포 이후 기존 사용자가 새 버전을 인지하고 앱 내에서 안전하게 업데이트할 수 있는 자동 업데이트 경로가 없다.

## Solution (해결 방안)

1. **사용자 선택형 Windows NSIS 인스톨러 패키징**: Windows 빌드 타겟을 사용자 선택형 NSIS 마법사(`Charge-Craft-Setup-${version}.exe`)로 전환하고, 기존 LLVM 사이드카(`extraResources`) 포함 및 GitHub Releases 퍼블리시 설정을 구성한다.
2. **GitHub Actions 자동 릴리즈 파이프라인**: `v*` 태그 푸시 시 `windows-latest` 러너에서 LLVM 사이드카 캐시·설치, 타입체크, 전체 테스트(`unit` + `e2e`), Electron 빌드, `CHANGELOG.md` 릴리즈 노트 자동 추출 및 GitHub Releases 즉시 공개 업로드(`.exe`, `.blockmap`, `latest.yml`)를 자동 실행한다.
3. **`release-charge-craft` 스킬 연동**: 로컬 Verification 단계는 기존처럼 `typecheck` + `test:all` + `electron:build`를 유지하고(NSIS 패키징은 CI에 위임), Ship 단계에서 릴리즈 커밋과 함께 annotated tag(`vX.Y.Z`)를 생성·푸시해 CI 릴리즈를 트리거하고 확인하도록 연동한다.
4. **백그라운드 자동 업데이트 및 UI (안 A)**: `electron-updater`를 도입해 앱 시작 시 무음 확인 및 백그라운드 자동 다운로드·종료 시 자동 설치를 수행한다. 메인 `WorkbenchShell` 상단 HUD 바 아래 슬림 `UpdateBanner`와 하단 `StatusBar` 우측 현재 버전(`vX.Y.Z`) 클릭형 수동 업데이트 확인 버튼을 배치하며, 재시작 설치 전 미저장 파일(`dirtyPaths`) 확인 및 보조 창 정리를 거친다.

## User Stories (사용자 스토리)

1. As a Windows user, I want to install Charge Craft via a standard NSIS installer (`Charge-Craft-Setup-${version}.exe`) with installation directory selection and Desktop/Start Menu shortcuts, so that I can install, launch, and uninstall the app like a native desktop application.
2. As a Charge Craft learner, I want the installed app to bundle the RISC-V LLVM toolchain sidecar automatically, so that I can build and verify firmware immediately after installation without manual toolchain setup.
3. As a maintainer, I want pushing a `v*` tag to trigger a GitHub Actions workflow that runs full verification, extracts release notes from `CHANGELOG.md`, and publishes the installer, `.blockmap`, and `latest.yml` to GitHub Releases, so that releases are reproducible and require no manual artifact upload.
4. As a maintainer using `release-charge-craft`, I want the Ship step to create and push the `vX.Y.Z` annotated tag alongside `master` and guide me to the GitHub Actions workflow, so that the release skill and CI release pipeline work as one seamless flow.
5. As an existing user, I want Charge Craft to check for updates silently on startup, download new versions in the background, and prompt me via a slim top banner only when ready to restart and install (or install automatically on quit), so that my learning workflow is never interrupted mid-session.
6. As an existing user, I want to click the current version (`vX.Y.Z`) button in the bottom status bar to manually check for updates and see clear progress, up-to-date, unsupported (dev), or error feedback in the top banner, so that I can verify or trigger updates on demand.
7. As an active learner editing firmware, I want the app to warn/confirm if I have unsaved files (`dirtyPaths`) and cleanly close auxiliary windows before restarting to install an update, so that I never lose unsaved code during an update.

## Implementation Decisions (구현 결정사항)

- **Windows NSIS 인스톨러 & 퍼블리시 설정**:
  - Windows 패키징 타겟을 사용자 선택형 NSIS(`oneClick: false`, `perMachine: false`, 설치 경로 변경 허용, 바탕화면·시작메뉴 바로가기 생성, 바로가기 이름 `Charge Craft`, 아티팩트명 `Charge-Craft-Setup-${version}.${ext}`)로 전환한다.
  - 기존 LLVM 사이드카 `extraResources` 구성은 그대로 유지하며, 로컬에서 빠른 언팩 상태만 확인하고 싶을 때를 위한 `--dir` 기반 언팩 스크립트는 보존한다.
  - GitHub Releases 퍼블리시(`provider: "github"`, `owner: "june8193"`, `repo: "Charge_Craft"`, `releaseType: "release"`)를 설정한다.
- **GitHub Actions 릴리즈 파이프라인**:
  - `v*` 태그 푸시 시 `windows-latest`에서 실행되며 `contents: write` 권한을 사용한다.
  - 실행 순서: 의존성 설치(`npm ci`) → LLVM 사이드카 캐시 복원 및 설치(`toolchain:setup`) → 타입체크(`typecheck`) → 전체 테스트(`test:all`, `unit` + `e2e`) → Electron 빌드(`electron:build`) → `CHANGELOG.md`에서 태그 버전에 해당하는 릴리즈 노트 추출(미존재 시 빈 노트로 폴백) → GitHub Release 생성/갱신(즉시 공개) → `electron-builder --win --publish always`로 인스톨러(`.exe`), `.blockmap`, `latest.yml` 업로드.
- **`release-charge-craft` 스킬 연동**:
  - 5단계(Verification)는 로컬에서 `typecheck`, `test:all`, `electron:build`만 실행하는 기존 범위를 유지하고, NSIS 인스톨러 패키징 및 업로드는 GitHub Actions에 위임한다.
  - 6단계(Ship)에서 `package.json`, `package-lock.json`, `CHANGELOG.md` 커밋 후 annotated tag `vX.Y.Z`를 생성(`git tag -a vX.Y.Z -m "release: vX.Y.Z"`)하여 `master`와 함께 원격에 푸시하고, 태그 푸시로 트리거된 GitHub Actions 워크플로우의 빌드·공개 업로드 결과를 확인하도록 안내한다.
- **자동 업데이트 상태 머신 & IPC 계약**:
  - `wiki-editor` 참조 구현 및 UI 프로토타입(`update-ui-prototype.html`)으로 확정된 핵심 상태 타입 형태:
    ```ts
    export type AppUpdateSource = 'auto' | 'manual';

    export type AppUpdateStatus =
      | { state: 'idle' }
      | { state: 'checking'; source: AppUpdateSource }
      | { state: 'available'; version: string; source: AppUpdateSource }
      | { state: 'downloading'; version: string; percent: number; source: AppUpdateSource }
      | { state: 'downloaded'; version: string; source: AppUpdateSource }
      | { state: 'up-to-date'; currentVersion: string; source: AppUpdateSource }
      | { state: 'unsupported'; reason: 'not-packaged'; source: AppUpdateSource }
      | { state: 'error'; message: string; source: AppUpdateSource };
    ```
  - 정책: `autoDownload = true`, `autoInstallOnAppQuit = true`. 앱 시작 시 패키징 환경에서만 1회 무음 자동 확인(`source: 'auto'`)을 수행한다. 미패키징 개발 환경에서는 자동 확인을 건너뛰며, 수동 확인 시 `unsupported` 상태를 반환한다. `checking` 또는 `downloading` 중 중복 확인 요청은 현재 상태를 유지하고 무시한다.
  - 재시작 설치 안전 절차: `quitAndInstall` 실행 전 `prepareQuitAndInstall` 훅을 통해 미저장 파일(`dirtyPaths`) 존재 시 사용자 확인을 거치고, 승인되면 열려 있는 Electron 보조 창을 정리한 뒤 `quitAndInstall()`을 호출한다. 거부 시 설치를 취소하고 현재 상태를 유지한다.
- **UI 배치 및 용어 사전 동기화 (안 A 확정)**:
  - **상단 `UpdateBanner`**: 메인 `WorkbenchShell`의 상단 HUD 바 바로 아래에 슬림 배너로 렌더링한다. `source === 'auto'`일 때는 `downloaded` 상태에서만 표시하고, `source === 'manual'`일 때는 `idle` 외 모든 상태(`checking`, `downloading` 진행률 바, `downloaded` + `지금 재시작하여 설치`/`나중에`, `up-to-date`, `error` + `다시 시도`, `unsupported`)를 표시한다. 보조 창(`AuxiliaryWindowView`)에는 렌더링하지 않는다.
  - **하단 `StatusBar` 버전 버튼**: 하단 상태바 우측 메모리 사용량 옆에 현재 앱 버전(`vX.Y.Z`) 클릭형 버튼을 배치한다. 클릭 시 수동 업데이트 확인을 트리거하고, `checking` 중 스피너를 표시하며, `downloaded` 상태에서는 `Update` 배지를 표시한다.
  - `GEMINI.md` 규칙에 따라 UI 변경과 동일 작업 내에서 `docs/ui-glossary.md`를 최신화한다.

## Testing Decisions (테스트 결정사항)

- 검증 기준: 내부 구현 세부사항이 아닌 공개 인터페이스와 사용자 관점의 외부 관찰 동작(릴리즈 노트 파싱 결과, 업데이트 상태 전이·IPC 브로드캐스트, DOM 배너/버튼 상태 및 재시작 가드)을 검증한다.
- 사전 합의된 테스트 심 (Pre-agreed Seams):
  1. **릴리즈 노트 추출기 공개 함수/CLI 심** (`extractReleaseNotes` + CLI 진입점)
     - **Catches**: 버전 정규화(`v` 접두사 유무), CRLF/LF 혼용, 인접 섹션 경계 파싱, 없는 버전 폴백 등 릴리즈 노트 추출 회귀.
     - **Misses**: 실제 GitHub Actions 러너 환경에서의 `gh release` 권한 및 네트워크 업로드 실패.
  2. **자동 업데이트 상태 머신 & IPC 핸들러 심** (주입된 `AppUpdaterLike` 어댑터 기반 `AutoUpdateService` + 업데이트 IPC 등록)
     - **Catches**: 시작 시 1회 자동 확인, 미패키징 가드, 중복 확인 방지, 다운로드 진행률 클램핑, 에러 처리, `prepareQuitAndInstall` 거부 시 `quitAndInstall` 미호출, IPC 채널 브로드캐스트 회귀.
     - **Misses**: 실제 GitHub Releases 서버와 `electron-updater` 바이너리/NSIS 실행 간 네트워크·파일시스템 상호작용.
  3. **WorkbenchShell 통합 업데이트 UI 심** (주입된 업데이트 브리지 API + `StatusBar` 버전 버튼 + `UpdateBanner` + `AuxiliaryWindowView`)
     - **Catches**: 자동 확인 시 `downloaded` 외 배너 비노출, 수동 확인 시 전 상태 배너·진행률·재시도·닫기 동작, `StatusBar` 버전 클릭·배지 표시, 미저장 파일(`dirtyPaths`) 확인 거부 시 설치 중단, 보조 창 배너 미노출 회귀.
     - **Misses**: 실제 Electron 윈도우 리사이즈/타이틀바 시각 레이아웃 및 CSS 애니메이션 렌더링 품질.
- *(위 심 목록은 `/ticket-runner`의 사전 합의된 심(Pre-agreed Seams)으로 사용된다.)*
- 참고할 기존 테스트 패턴: Charge Craft의 기존 `StatusBar`·`WorkbenchShell`·메인 IPC 단위 테스트 패턴과 `wiki-editor`의 `AutoUpdateService`·`UpdateBanner` 테스트 패턴.

## Out of Scope (범위 제외 사항)

- Windows 코드 서명(Authenticode / EV 인증서) 및 SmartScreen 평판 등록
- macOS / Linux 설치파일(DMG, AppImage, deb 등) CI 빌드 및 자동 업데이트
- 별도 설정 모달 또는 자동 확인 ON/OFF 토글 팝오버 UI(안 C)
- 프리릴리즈 / 베타 업데이트 채널 분리

## Further Notes (기타 참고사항)

- Charge Craft는 LLVM 사이드카(`.toolchain/llvm`)를 번들링하므로 초기 NSIS 인스톨러 용량이 크지만, `electron-builder`가 함께 업로드하는 `.blockmap`을 통해 LLVM 버전 변경이 없는 앱 업데이트 시에는 차등(differential) 다운로드가 동작한다.
- 코드 서명 미적용 환경에서도 `latest.yml`에 포함된 SHA-512 체크섬 검증을 통해 다운로드된 업데이트 패키지의 무결성이 보장된다.
