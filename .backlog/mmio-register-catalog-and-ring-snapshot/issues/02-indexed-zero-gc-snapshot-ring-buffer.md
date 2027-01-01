# 02 — 고정 인덱스 Zero-GC 링버퍼 및 Ch 3~8 과거 스냅샷 복원

**Spec:** [spec.md](../spec.md)

**What to build:** `SnapshotRingBuffer`가 고정 크기 연속 `Uint32Array` 레지스터 블록 슬라이스와 전체 물리 플랜트·결함 이력(전류, 온도, 다이오드 단락, RCD 트립, 릴레이 융착, `S2 Switch`, `Inlet Lock` 등)을 Zero-GC로 기록하도록 확장하고, `getSnapshotAtCycle()`의 실시간 주변장치 참조를 전면 제거한다.

**Blocked by:** 01-mmio-register-descriptor-catalog

**Status:** ready-for-agent

- [ ] 실패하는 테스트(Red)로 Ch 3~8 레지스터와 전류/온도/결함 플래그가 이후 시점에 변경되어도 `getSnapshotAtCycle()`이 과거 시점 값을 그대로 반환하는지 검증한다.
- [ ] `SnapshotRingBuffer`가 25개 수동 컬럼 배열 대신 카탈로그 크기 기반 연속 `Uint32Array` 슬라이스와 전체 플랜트/결함 플래그를 Zero-GC로 저장·랩어라운드한다.
- [ ] `getSnapshotAtCycle()`이 현재 살아 있는 `PeripheralBus`나 플랜트 상태를 읽지 않는다.
- [ ] 오실로스코프·링버퍼 및 시뮬레이션 세션 테스트가 모두 통과한다.
