# 02 — 비무음(NSIS) 설치 전환, 수동 소스 승격 및 설치 중 상태 가드

**Spec:** [spec.md](../spec.md)

**What to build:** `AutoUpdateService`에서 Windows NSIS 설치 진행 창이 보이도록 `quitAndInstall(false, true)`로 전환하고, 백그라운드(`auto`) 확인·다운로드 중 수동 업데이트 확인이 호출되면 `source`를 `'manual'`로 승격해 배너가 누락되지 않도록 보강하며, `UpdateBanner`에 `isInstalling` 상태(`설치 준비 중…` 라벨 및 중복 클릭 방지)를 추가한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] `AutoUpdateService.quitAndInstall()`이 `updater.quitAndInstall(false, true)`(`isSilent = false`, `isForceRunAfter = true`)를 호출한다.
- [ ] `checking` / `available` / `downloading` 상태에서 `checkForUpdates('manual')`가 호출되면 기존 진행을 유지한 채 `source`를 `'manual'`로 승격하고 최신 상태 이벤트를 발행한다.
- [ ] `UpdateBanner`가 `isInstalling` prop이 `true`일 때 `지금 재시작하여 설치` 버튼을 `설치 준비 중…`으로 변경하고 `지금 재시작하여 설치` 및 `나중에` 버튼을 비활성화한다.
- [ ] 미저장 파일 확인 모달에서 취소하거나 설치가 거절된 경우 설치 중 상태가 `false`로 복구되어 다시 클릭할 수 있다.
- [ ] `AutoUpdateService` 상태 전이/인자 및 `UpdateBanner` 설치 중 상태에 대한 TDD 테스트가 작성되고 통과한다.
