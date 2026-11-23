# 03 — RV32IM + GPIO 샌드박스 & 실시간 Testbed 구동

**Spec:** [spec.md](../spec.md)

**What to build:** `10 MHz`(`CPI = 1`) Zero-GC `TypedArray` 기반 순수 TS `RV32IM` 에뮬레이터, 메모리 권한 보호(`HardFault` 트랩), `SYS`·`GPIO`(`DIR`, `OUT`, `IN`, 원자적 `BSRR`) 주변장치 및 `Testbed` 보드 모델을 `Simulation Worker`에 탑재하여, 플레이어가 `Sandbox Run` / `Pause` / `Reset`(및 배속 전환, `Aux` 입력 토글)을 조작하면 `while(1)` 펌웨어가 UI 프리징 없이 60Hz 스트리밍으로 풀스크린 `Testbed`의 상태·폴트 LED와 컨택터 코일을 실시간 구동하고 잘못된 주소 접근 시 `HardFault` 소스 줄을 진단 드로어에 표시하는 수직 슬라이스.

**Blocked by:** 02-native-clang-build-and-diagnostics-drawer

**Status:** ready-for-agent

- [ ] `SimulationSession`이 `BuildEngine`이 생성한 `RV32IM .elf`를 `Flash`(`0x0800_0000`, `R-X`)와 `SRAM`(`0x2000_0000`, `RW-`, `.data` 복사 및 `.bss` 0 초기화)에 로드하고, `RV32IM` 정수·곱셈/나눗셈 명령어를 `10 MHz`(`CPI = 1`) 결정론적으로 실행한다.
- [ ] `NULL`/미매핑 영역(`0x0000_0000 ~ 0x07FF_FFFF`), `Flash` 쓰기, `SRAM` 실행 페치, 미할당 MMIO 오프셋 접근 시 즉시 `HardFault`로 정지하고 `.debug_line`을 통해 원인 `file:line`과 결함 주소를 반환한다.
- [ ] `SYS`(`RST_SR`, `CYCLE_LO`, `CYCLE_HI`)와 `GPIO`(`DIR`, `OUT`, `IN`, 원자적 `BSRR` Set/Reset 및 동시 세팅 시 Set 우선)가 명세대로 동작하며, `Pin 0`(컨택터 코일)·`Pin 1`(상태 LED)·`Pin 2`(폴트 LED)·`Pin 8`(`Aux` 입력)이 `Testbed` 상태와 Lockstep으로 연동된다.
- [ ] 단일 `Simulation Worker`가 무한 루프(`while(1)`) 펌웨어를 메인 스레드 블로킹 없이 실행하며 약 16ms(60Hz)마다 `SimulationFrameDelta`(`Transferable`)로 최신 `Testbed` 핀 상태·클럭·`HardFault` 이벤트를 렌더러에 스트리밍한다.
- [ ] UI 상단/무대의 `Sandbox Run` / `Pause` / `Reset` / 배속 제어 / `Aux` 입력 스위치가 동작해 실제 C 코드로 켠 LED·컨택터 상태와 `10MHz · ms` 시계가 풀스크린 `Testbed`에 실시간 반영되며, `HardFault` 발생 시 진단 드로어가 자동 펼쳐져 해당 줄로 점프한다.
