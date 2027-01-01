# 04 — `Virtual MCU` MMIO와 `Testbed Plant` 심 분리

**Spec:** [spec.md](../spec.md)

**What to build:** 온칩 MMIO 버스에 혼재된 오프칩 물리 플랜트(컨택터 지연, 릴레이 융착, `Inlet Lock` 기계/스톨, EVSE CP PWM, 다이오드 단락, CP 글리치)와 세션 생성자의 13개 피어 콜백 인터락을 단일 깊은 **Testbed Plant** 모듈로 분리하고, 순수 온칩 MMIO와의 명확한 락스텝 심을 확립한다.

**Blocked by:** 02-unified-testbed-stimulus-patch-and-stage-presets, 03-lockstep-peer-scheduling-with-breakpoints-and-pure-snapshot

**Status:** ready-for-agent

- [ ] 온칩 `PeripheralBus`는 순수 MMIO 레지스터 디코딩·인터럽트 신호에 집중하고 오프칩 물리/전기 모델과 프로토콜 피어 상태는 `Testbed Plant`가 단일 소유한다.
- [ ] `S2 Switch`, `Inlet Lock`, BMS DC 릴레이, HV 버스, SLAC/SDP/V2G 간 교차 안전 인터락과 다음 예정 사이클 계산이 `Testbed Plant` 내부에 집중된다.
- [ ] `SimulationSession`은 ELF 로딩, 스텝/브레이크포인트 제어, 로그/트레이스 조율에 집중하며 `Virtual MCU ↔ Testbed Plant` 락스텝 심을 통해 양쪽을 전진시킨다.
- [ ] 기존 모든 시뮬레이션·주변장치·프로토콜 응답기 테스트가 동작 변경 없이 통과한다.
