# 02 — 시뮬레이션 상태 완전 연동 및 보드 인터랙션

**Spec:** [spec.md](../spec.md)

**What to build:** 그래픽 보드를 시뮬레이션 실행 상태(`PAUSED` 및 `Snapshot Cursor` 시 연속 흐름 일시정지 및 스텝 전환 시 단발 펄스, `Speed 0.1x~5x` 클램핑 흐름 속도 조절, `HARDFAULT` 시 MCU 칩 붉은 경고 및 배지)와 완전히 연동하고, 보드 위 `AUX SW (Pin 8)` 직접 클릭 토글 및 부품/핀 호버 시 핀 번호·MMIO 비트 툴팁을 구현한다.

**Blocked by:** 01-pcb-board-and-gpio-signal-flow

**Status:** ready-for-agent

- [ ] `snapshot.status === 'paused'`(또는 읽기 전용 스냅샷 커서 상태)일 때 연속 트레이스 흐름 애니메이션이 일시정지 상태로 전환되며, 스텝 실행으로 `LOW → HIGH` 전환이 발생하면 단발 펄스는 정상 트리거됨을 검증한다.
- [ ] `speed` 값(`0.1x ~ 5x`) 변경에 따라 트레이스 흐름 애니메이션 주기가 완만한 클램핑 범위 내에서 조절됨을 검증한다.
- [ ] `snapshot.hardFault !== null`일 때 MCU 패키지 상태가 `'fault'`로 전환되어 붉은 경고 스타일과 `FAULT` 배지가 표시됨을 검증한다.
- [ ] PCB 보드 위 `AUX SW (Pin 8)`를 직접 클릭하면 `onToggleAux`가 호출되고, 기존 `AUX INPUT` 카드와 보드 상태가 동시에 동기화됨을 검증한다.
- [ ] MCU, STATUS LED, FAULT LED, CONTACTOR COIL, AUX SW 호버 시 핀 번호와 관련 MMIO 레지스터/비트 안내 툴팁이 표시됨을 검증한다.
