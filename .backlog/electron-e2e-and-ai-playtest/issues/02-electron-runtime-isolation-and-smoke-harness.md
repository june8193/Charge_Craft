# 02 — Electron 격리·백그라운드 런타임 및 부팅 스모크 하네스 구축

**Spec:** [spec.md](../spec.md)

**What to build:** Electron 메인 프로세스에 `userData` 완전 격리, 시작 시 자동 업데이트 조회 비활성화, 데스크톱 포커스를 빼앗지 않으면서 `requestAnimationFrame`과 PNG 스크린샷 렌더링을 유지하는 백그라운드 창 모드(보조 창 포커스 억제 및 `--headed` 관전 전환 포함)를 도입하고, Playwright Electron 하네스로 실제 빌드된 앱을 격리 기동해 `HomeScreen` 부팅·버전 표시·`Stage 0-1` 진입·`SpotlightOverlay` 실제 픽셀 좌표(`> 0`) 및 백그라운드 PNG 스크린샷 캡처까지 관통하는 첫 스모크 E2E 슬라이스를 완성한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] 환경변수 계약을 통해 격리 `userData` 디렉토리(`app.whenReady()` 이전 `userData` 경로 오버라이드 및 `<userData>/workspace` 저장소 적용), 자동 업데이트 시작 조회 비활성화, 백그라운드 창 모드(`headlessWindow`)를 해석하는 런타임 옵션 모듈과 단위 테스트가 TDD로 구현된다.
- [ ] 백그라운드 창 모드 활성화 시 메인 창과 보조 창이 화면 노출·작업 표시줄 노출·OS 포커스 탈취 없이(`AuxiliaryWindowManager` 보조 창 재사용 시 `show`/`focus` 생략 포함) 렌더링 스로틀링 해제 상태로 구동되며, 관전 모드 지정 시 일반 가시 창으로 구동된다.
- [ ] Playwright Electron 테스트 설정, 전용 실행 스크립트(`test:electron`), 테스트별 임시 `userData` 생성·정리 하네스가 구성되고, Playwright 산출물 및 `.playtest` 경로가 `.gitignore`에 추가된다.
- [ ] 프로덕션 빌드 산출물로 Electron 앱을 실제 기동하여 Preload 브리지를 통한 `HomeScreen` 버전 노출, 새 게임 시작 후 `Stage 0-1` `SpotlightOverlay` 웰컴 카드/컷아웃의 0이 아닌 실제 `getBoundingClientRect()` 픽셀 크기, 비어 있지 않은 PNG 스크린샷 캡처, 호스트 기본 사용자 세이브 디렉토리 무변경을 검증하는 첫 스모크 E2E가 통과한다.
