# 03 — 워크스페이스 브리지 Non-Optional 엄격화 및 죽은 폴백 분기 제거

**Spec:** [spec.md](../spec.md)

**What to build:** 렌더러 테스트들에 남아 있던 구형 부분 브리지 스텁을 `createInMemoryWorkspaceBridge` 기반으로 전환한 뒤, `WorkspaceBridgeApi`의 모든 optional(`?`) 메서드 수식어를 제거하고 프로덕션 렌더러 뷰·훅에 새어 나와 있던 `!bridge.xyz` 방어 폴백 분기를 일괄 정리한다.

**Blocked by:** `01-delta-file-and-snapshot-sync-preserving-mtimeseq`, `02-ipc-channel-parity-and-configurable-in-memory-bridge`

**Status:** ready-for-agent

- [ ] 렌더러 테스트 전반의 수동 4-메서드 브리지 스텁들이 `createInMemoryWorkspaceBridge`(필요 시 `overrides` 활용)로 교체된다.
- [ ] `WorkspaceBridgeApi` 인터페이스의 27개 메서드가 모두 non-optional 필수 계약으로 선언된다.
- [ ] 최상위 워크벤치 셸, 세이브 관리 훅, 보조 창 뷰, 타이틀바 등의 불필요한 `bridge.method?.` 옵셔널 체이닝과 절대 실행되지 않던 `!bridge.createSave` / `!bridge.listSaves` / `!bridge.importSaveZip` 등 방어 폴백 코드가 제거된다.
- [ ] 전체 단위/통합 테스트 수트 및 타입체크가 모두 통과한다.
