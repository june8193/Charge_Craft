# 02 — 레거시 단수 아티팩트 필드 및 cachedMainObjectBytes 6개 모듈 배선 제거

**Spec:** [spec.md](../spec.md)

**What to build:** 툴체인 출력의 레거시 단수 중복 필드(`objectBytes`, `preprocessedSource`)를 경로 기반 아티팩트 맵(`objectsByPath`, `preprocessedByFile`)으로 일원화하고, 렌더러·IPC 계약·`preload`·IPC 핸들러·워크스페이스 서비스·`BuildEngine`·`CompilerToolchain` 6개 계층을 관통하던 단일 파일 시절의 `cachedMainObjectBytes` 인자를 제거한다.

**Blocked by:** `01-action-plan-toolchain-executor-and-makefile-target-fidelity`

**Status:** ready-for-agent

- [ ] `ToolchainBuildOutput`에서 단수 `objectBytes` 및 `preprocessedSource` 필드가 제거되고 경로 기반 `objectsByPath`·`preprocessedByFile` 맵으로 일원화된다.
- [ ] 렌더러, `ipcContract`, `preload`, `ipcHandlers`, 워크스페이스 서비스, `BuildEngine.buildVerify`에서 `cachedMainObjectBytes` 파라미터와 관련 ref가 완전히 제거된다.
- [ ] 하단 패널 `.i Preview` 및 `Build Pipeline` 오버레이의 `.o` 심볼 목록·메모리 맵 표시가 경로 기반 아티팩트 맵으로부터 기존과 동일하게 동작한다.
- [ ] 관련 빌드 엔진·IPC·렌더러 테스트를 새 좁은 Seam에 맞게 갱신하고 타입체크를 통과한다.
