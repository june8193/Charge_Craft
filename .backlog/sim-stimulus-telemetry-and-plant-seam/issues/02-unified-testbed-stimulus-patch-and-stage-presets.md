# 02 — 통합 Testbed 자극 패치 및 스테이지 프리셋 심 도입

**Spec:** [spec.md](../spec.md)

**What to build:** 18개 이상 개별 세터 커맨드, 28분기 명령 스위치, 24개 클라이언트 래퍼, 14개 `onSet*` UI 콜백, 26분기 물리 입력 적용 로직 및 UI 셸에 누수된 스테이지별 `Testbed` 프리셋 설정을 단일 **Testbed 자극 패치**와 **스테이지 프리셋 적용** 명령으로 통합한다(Expand-Contract).

**Blocked by:** 01-fix-v2g-telemetry-and-structured-snapshot-seam

**Status:** ready-for-agent

- [ ] `SimulationSession`, `SimulationTransport` 명령 규약, `SimulationClient`, `PhysicalPinVerifier`, `TestbedStage`가 동일한 Testbed 자극 패치 형식을 공유한다.
- [ ] 스테이지 진입/빌드 시 EVCC 인렛 모드, `CAN-FD`/SLAC/SDP/V2G 활성화, 기본 CP/PWM 프리셋 계산이 UI 셸에서 시뮬레이션 계층으로 이동한다.
- [ ] 수동 `Sandbox` 결함 토글과 자동 `Verification Scenario` 물리 입력 주입이 동일한 자극 패치 경로를 통과하며 기존 동작이 동일하게 유지된다.
- [ ] `Testbed` UI 통합 테스트 및 시뮬레이션/검증 관련 테스트가 모두 통과하고, UI 제어 설명 변경 시 `docs/ui-glossary.md`를 동기화한다.
