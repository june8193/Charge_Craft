# 02 — 실시간 빌드 세부 단계(Makefile·컴파일·링크) IPC 진행 연동

**Spec:** [spec.md](../spec.md)

**What to build:** 메인 프로세스의 빌드 엔진(`BuildEngine`)과 네이티브 컴파일러 툴체인(`NativeCompilerToolchain`)에서 실제 빌드 진행 단계(`'makefile'` → `'compile'` → `'link'`)를 콜백으로 보고하고, 워크스페이스 서비스·Electron IPC/Preload·인메모리 브리지의 `buildVerify` 경로를 통해 `verifyRunId`로 스코프된 `onBuildVerifyProgress` 이벤트를 렌더러로 스트리밍한다. 렌더러는 활성 `verifyRunId`와 일치하는 이벤트만 수락해 `'펌웨어 빌드'` 1줄 행의 우측 라벨과 `Verify` 버튼 라벨(`Checking Makefile…` / `Compiling…` / `Linking ELF…`)을 실시간 갱신하고, 완료 시 빌드 소요 시간(`ms`)을, 실패 시 실패 단계를 표시한다. 백그라운드 누적 회귀 재검증은 `verifyRunId` 없이 호출되어 진행 이벤트를 발행하지 않는다.

**Blocked by:** 01-instant-progress-card-and-state-machine

**Status:** ready-for-agent

- [ ] `BuildEngine.buildVerify` 및 `NativeCompilerToolchain`이 실제 실행 순서에 따라 `'makefile'`(Makefile 스테이지 시), `'compile'`, `'link'` 진행 콜백을 호출한다.
- [ ] `WorkspaceBridgeApi.buildVerify`가 선택적 `verifyRunId` 옵션을 받고 `onBuildVerifyProgress` 구독을 통해 Electron IPC와 `InMemoryWorkspaceBridge` 양쪽에서 동일하게 이벤트를 전달한다.
- [ ] `WorkbenchShell`에서 `Verify` 실행 시 `verifyRunId`가 일치하는 진행 이벤트만 카드의 `'펌웨어 빌드'` 1줄 상태와 `Verify` 버튼 라벨에 실시간 반영된다.
- [ ] 빌드 성공 시 경과 시간(`ms`)과 함께 빌드 행이 완료(`✓`)로 전환되고, 빌드 실패 시 `failedStage`에 맞는 오류 라벨(`Makefile 규칙 실패` / `clang 컴파일 실패` / `ld.lld 링크 실패`)과 에러 요약이 표시된다.
- [ ] 백그라운드 누적 회귀 재검증 호출은 `verifyRunId`를 전달하지 않으며 활성 `VerifyFeedbackCard` 상태를 절대 변경하지 않는다.
