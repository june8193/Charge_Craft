# 03 — 플로팅 오실로스코프(하단 스냅) & 읽기 전용 스냅샷 커서

**Spec:** [spec.md](../spec.md)

**What to build:** `1-2` 진입 시 잠금(`🔒`)이 해제되는 플로팅 **오실로스코프** 창(하단 마그네틱 스냅 + 60Hz Min-Max 피크 보존 데시메이션 Canvas 파형 뷰어)을 구축하고, 일시정지/`Verify` 실패 정지 상태에서 과거 파형을 클릭하면 이벤트 링버퍼에 기록된 당시 `PC` 줄·`MMIO`·전역변수를 읽기 전용으로 조회하는 **스냅샷 커서**를 완결하는 수직 슬라이스.

**Blocked by:** 01-stage-switching-and-stage-1-2-gpio-input, 02-step-debugger-breakpoints-and-watch

**Status:** ready-for-agent

- [ ] 스테이지 `1-2` 진입 시 `Oscilloscope` 창 및 런처 버튼의 잠금(`🔒`)이 해제되며, 자유 드래그·최소화·`Testbed` 하단 마그네틱 스냅 상태가 `WorkbenchLayout`에 영속 저장된다.
- [ ] `Simulation Worker`가 매 16ms(60Hz)마다 `Transferable` `TypedArray` 기반 Min-Max 피크 보존 데시메이션 프레임을 전송해 짧은 펄스(`~5 µs`)가 소실되지 않고 디지털 채널(`CONTACTOR_COIL`, `STATUS_LED`, `FAULT_LED`, `CONTACTOR_AUX`) 파형이 Canvas에 렌더링된다.
- [ ] `SimulationSession`이 고정 크기 Zero-GC 이벤트 링버퍼에 주요 시점(`GPIO` 변화, 브레이크포인트/실패 정지 등)의 `cycleCount`, `pc`, `MMIO` 스냅샷 및 전역변수 슬라이스를 기록한다.
- [ ] 정지 상태에서 파형의 과거 샘플/마커를 클릭하면 읽기 전용 스냅샷 커서가 이동하여 해당 사이클의 소스 줄(`PC`), 32비트 `MMIO` 비트필드, 전역변수 워치를 표시하고, 스냅샷 조회 중 `Continue`/`Step` 실행 재개 시 항상 현재 정지 헤드에서 정상 진행됨을 보장한다.
- [ ] Vitest 코어·렌더러 테스트에서 피크 보존 데시메이션 무손실, 링버퍼 스냅샷 조회, 스냅샷 커서 클릭 후 재개 시 헤드 불변성이 검증된다.
