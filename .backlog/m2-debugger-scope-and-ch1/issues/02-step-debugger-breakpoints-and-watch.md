# 02 — .debug_line 스텝 디버거, 거터 브레이크포인트 & MMIO·전역 워치

**Spec:** [spec.md](../spec.md)

**What to build:** 에디터 거터 클릭으로 줄 단위 브레이크포인트를 설정하고, Lockstep 가상 시간과 동기화된 `Continue` · `Source Step Over` · `Source Step Into` · `Instruction Step (1 cycle)` 실행 제어로 `PC` 실행 줄을 추적하며, 정지 시 인터랙티브 32비트 MMIO 비트필드 실시간 대조 및 `.symtab` 기반 전역변수 워치(`uint`/`int`/`hex`)를 관찰할 수 있는 수직 슬라이스.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] CodeMirror 6 에디터 줄 번호 거터에서 브레이크포인트 토글이 가능하며, `.debug_line` 테이블을 통해 해당 소스 줄의 실행 주소(`PC`)에 정확히 매핑되어 실행 중 해당 지점에서 즉시 일시정지한다.
- [ ] `SimulationSession`과 `Simulation Worker` 프로토콜이 `Continue`, `Source Step Into`, `Source Step Over`, `Instruction Step (1 cycle)` 4종 제어를 Lockstep 가상 시간(실행된 사이클 수만큼만 `Testbed` 및 주변장치 전진)으로 지원한다.
- [ ] 디버거 정지 시 에디터에 현재 실행 줄(`PC`) 하이라이트가 표시되고, `Reference Manual` 및 워치 패널의 32비트 `SYS`/`GPIO` MMIO 비트필드가 현재 레지스터 값과 실시간 대조·하이라이트된다.
- [ ] `.symtab`의 데이터 심볼(주소·바이트 크기)을 기반으로 전역변수 워치 목록이 표시되며, 1/2/4바이트 스칼라에 대한 `uint` / `int` / `hex` 포맷 토글(4바이트 초과는 바이트 덤프)을 지원한다.
- [ ] Vitest 코어 및 렌더러 통합 테스트에서 브레이크포인트 정지, 4종 스텝 동작, MMIO 값 및 전역변수 워치 갱신이 실제 컴파일된 ELF로 검증된다.
