# 02 — IPC 28개 채널 패리티 검증 및 확장 가능한 인메모리 브리지 팩토리

**Spec:** [spec.md](../spec.md)

**What to build:** `ipcContract`·`preload`·`ipcHandlers` 3자 간 모든 IPC 채널 문자열과 노출 브리지 메서드 키의 1:1 패리티를 검증하는 자동 계약 테스트를 구축하고, `createInMemoryWorkspaceBridge`가 커스텀 저장소·툴체인·개별 메서드 오버라이드를 주입받을 수 있도록 확장한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] `preload`가 `contextBridge`로 노출하는 브리지 메서드 집합이 `WorkspaceBridgeApi`의 전체 메서드 집합과 일치하고, 사용하는 모든 IPC 채널 문자열이 `IPC_CHANNELS` 상수 및 `ipcHandlers` 등록 채널과 1:1로 일치함을 검증하는 계약 테스트가 추가된다.
- [ ] `createInMemoryWorkspaceBridge`가 기존 단일 `toolchain` 인자 호출을 깨뜨리지 않으면서 `{ storage?, toolchain?, overrides? }` 형태의 구성 옵션을 지원해 테스트에서 부분 수동 스텁 없이 특정 메서드 스파이/오버라이드를 주입할 수 있다.
- [ ] 메인-렌더러 IPC 채널 패리티 & 엄격 브리지 계약 심 테스트와 기존 메인 프로세스 테스트 및 타입체크가 모두 통과한다.
