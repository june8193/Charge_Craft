# 03 — 핵심 런타임 스모크 E2E 스위트 완성 및 릴리즈 게이트 연동

**Spec:** [spec.md](../spec.md)

**What to build:** Playwright Electron 하네스와 스테이지 시드 빌더 위에 Charge Craft의 핵심 데스크톱 런타임 경계(실제 에디터 입력 → 네이티브 빌드 → `Simulation Worker` 실행 → `Verify` 통과, 멀티 `BrowserWindow` 보조 창 왕복, 재기동 간 로컬 디스크 영속성, `ResizeSash` 실제 포인터 드래그)를 검증하는 스모크 E2E 스위트를 완성하고, 로컬 릴리즈 스킬 및 배포 CI 워크플로우의 필수 검증 게이트로 연결한다.

**Blocked by:** `01-prefactor-golden-stage-seed-builder`, `02-electron-runtime-isolation-and-smoke-harness`

**Status:** ready-for-agent

- [ ] 실제 CodeMirror 에디터 UI 입력으로 C 펌웨어를 수정한 뒤 `Sandbox Run` 실행 시 프로덕션 번들 `Simulation Worker`를 통해 가상 MCU 사이클 진행 및 LED 상태 갱신이 이루어지고, `Verify` 실행 시 `VerifyClearModal`(`PASS`)이 표시되는 스모크 시나리오가 통과한다.
- [ ] 팝아웃 액션 실행 시 두 번째 Electron `BrowserWindow`가 쿼리 라우팅으로 생성되어 메인 창과 상태가 동기화되고, 보조 창을 닫으면 메인 창 도킹 영역으로 자동 복귀하는 멀티 윈도우 스모크 시나리오가 통과한다.
- [ ] 코드 수정 및 저장 후 Electron 프로세스를 완전히 종료했다가 동일한 격리 `userData` 경로로 재기동했을 때, `HomeScreen` `이어하기`를 통해 수정된 소스코드가 로컬 디스크(`LocalFsStorage`)에서 그대로 복원되는 영속성 스모크 시나리오가 통과한다.
- [ ] `ResizeSash`를 실제 마우스 포인터 좌표로 드래그했을 때 도킹 패널의 실제 렌더링 픽셀 폭(`getBoundingClientRect`)이 변하는 레이아웃 상호작용 스모크 시나리오가 통과한다.
- [ ] 로컬 릴리즈 검증 스킬 절차와 GitHub Actions 릴리즈 워크플로우의 Electron 앱 빌드 직후 단계에 Playwright Electron 스모크 검증이 필수 통과 게이트로 반영된다.
