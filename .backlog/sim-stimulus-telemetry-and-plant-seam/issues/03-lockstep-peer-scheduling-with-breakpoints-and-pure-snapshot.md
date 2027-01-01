# 03 — 브레이크포인트 중 CAN/V2G 락스텝 스케줄링 복구 및 순수 `getSnapshot()`

**Spec:** [spec.md](../spec.md)

**What to build:** 브레이크포인트 활성 실행·단일 명령 스텝·소스 스텝 모두에서 `CAN-FD` 및 지연된 `SECC V2G` 응답 스케줄링이 일반 실행과 동일하게 락스텝으로 전진하도록 단일 전진 경로를 통합하고, `getSnapshot()`이 내부 상태를 변경하지 않는 순수 읽기가 되도록 수정한다.

**Blocked by:** 01-fix-v2g-telemetry-and-structured-snapshot-seam

**Status:** ready-for-agent

- [ ] 실패하는 테스트(Red)로 소스 브레이크포인트가 설정된 상태에서 `CAN-FD` 프레임과 지연된 `SECC V2G` 응답이 정상 가상 시간에 도착하는지 먼저 검증한다.
- [ ] 실패하는 테스트(Red)로 `getSnapshot()`을 반복 호출해도 BMS 전류, PLC 수신 큐, V2G 상태 등 시뮬레이션 내부 상태가 변이되지 않음을 검증한다.
- [ ] 일반 `step`, 브레이크포인트 `step`, 명령 스텝, 소스 스텝이 단일 락스텝 피어 스케줄링 규칙을 공유한다(`ADR-0003` 준수).
- [ ] 디버거·`CAN-FD`·`SECC V2G`·시뮬레이션 세션 테스트가 모두 통과한다.
