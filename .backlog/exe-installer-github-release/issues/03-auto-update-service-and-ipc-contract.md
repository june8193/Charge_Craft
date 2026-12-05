# 03 — 자동 업데이트 서비스 상태 머신 및 Preload/IPC 계약 구축

**Spec:** [spec.md](../spec.md)

**What to build:** `electron-updater`를 도입해 백그라운드 자동 다운로드·종료 시 자동 설치를 관리하는 메인 프로세스 자동 업데이트 상태 머신 서비스와, 앱 버전·업데이트 상태 조회·수동 확인·재시작 설치·상태 변경 브로드캐스트를 제공하는 Preload/IPC 계약을 구현한다.

**Blocked by:** 01-nsis-installer-and-publish-config

**Status:** ready-for-agent

- [ ] `electron-updater` 의존성을 추가하고 프로토타입에서 확정된 `AppUpdateSource`/`AppUpdateStatus` 타입 계약 및 업데이트 브리지 API 계약을 정의한다.
- [ ] 주입 가능한 `AppUpdaterLike` 어댑터 기반의 자동 업데이트 서비스를 TDD로 구현한다(`autoDownload: true`, `autoInstallOnAppQuit: true`, 패키징 환경 시작 시 1회 무음 자동 확인, 미패키징 환경 가드 및 수동 확인 시 `unsupported` 반환, `checking`/`downloading` 중복 확인 방지, 진행률 클램핑 및 에러 처리).
- [ ] `prepareQuitAndInstall` 훅을 통해 승인 시에만 열려 있는 보조 창을 정리하고 `quitAndInstall()`을 호출하며, 거부 시 설치를 중단한다.
- [ ] 메인 IPC 핸들러와 Preload 브리지를 등록하고 상태 머신 및 IPC 계약 단위 테스트가 모두 통과하는지 검증한다.
