# Spec: M2 스텝 디버거, 플로팅 오실로스코프 및 Ch 1 완주

## Problem Statement (문제 정의)

M1에서 `Charge Craft` 데스크톱 앱의 첫 수직 슬라이스(`1-1. 비트와 LED`)가 개통되었으나, 현재는 단일 스테이지(`1-1`)와 `GPIO` 출력 제어, 단순 `Run`/`Pause` 수준만 지원한다. 이로 인해 플레이어는 `Aux` 보조 접점 입력 폴링(`1-2`), 시리얼 콘솔 직접 구현(`1-3`), 아날로그 전압 측정(`1-4`), 줄 단위 스텝 디버깅 및 파형·레지스터·전역변수 관찰을 통해 **Ch 1 전체(`1-1` ~ `1-5 POST` 인증)**를 완주할 수 없다.

## Solution (해결 방안)

`UART0`·`ADC0` 주변장치, `.debug_line`/`.symtab` 기반 스텝 디버거 및 인터랙티브 32비트 MMIO·전역변수 워치, 60Hz Min-Max 피크 보존 **플로팅 오실로스코프**(하단 마그네틱 스냅 + 이벤트 링버퍼 기반 읽기 전용 스냅샷 커서), Build 2단계(읽기 전용 `include/mcu.h`·`include/ch1_contract.h`), 그리고 `1-2`~`1-5(Ch 1 Certification — POST)` 누적 검증 및 비차단 회귀 배지를 수직 슬라이스로 구현하여 Ch 1 완주 루프를 완성한다.

## User Stories (사용자 스토리)

1. As a player, I want to switch between unlocked stages in the Tech Tree, view each stage's briefing/checklist, and copy new function stubs into my clipboard without my `src/main.c` ever being overwritten, so that I can progress through Ch 1 within my persistent firmware workspace.
2. As a player, I want to set line breakpoints in the editor gutter, run `Continue`, `Source Step Over`, `Source Step Into`, and `Instruction Step (1 cycle)` in deterministic Lockstep, and inspect live 32-bit MMIO bitfields plus `.symtab` global variables (`uint`/`int`/`hex`), so that I can debug firmware execution cycle-by-cycle.
3. As a player entering stage `1-2`, I want to unlock a floating `Oscilloscope` window with bottom magnetic snap, 60Hz peak-preserving waveforms, progressive channels (`1-2` digital → `1-3` `UART_TX` markers → `1-4` `CP`/`PP` analog), and a read-only snapshot cursor over past samples, so that I can correlate electrical signals with `PC`, `MMIO`, and global state at any past point.
4. As a player in stage `1-3`, I want `UART0` (`SR.TX_READY` polling + `TXDR`) and Build Stage 2 (`include/mcu.h` peripheral pointers without bit masks + `include/ch1_contract.h`) to unlock, permanently enabling the bottom `UART0` Serial Monitor upon clearing `1-3`, so that I can use `UART0` as an embedded debug console throughout the game.
5. As a player in stage `1-4`, I want to measure `CP` (`CH0`) and `PP` (`CH1`) voltages via `ADC0` polling using integer millivolt scaling and test my firmware against manual `CP` (`+12V/+9V/+6V/0V/-12V`) and `PP` presets in `Sandbox Run`, so that I can verify analog conversion without floating-point math.
6. As a player in stage `1-5`, I want to pass `Ch 1 Certification — POST` (`bool post_run(void)`) alongside all cumulative `1-1`~`1-5` scenarios and see a non-blocking regression badge whenever I run `Verify`, so that I know my single codebase reliably satisfies every Ch 1 hardware contract.

## Implementation Decisions (구현 결정사항)

### 1. M2 주변장치 규격 (`UART0`, `ADC0`) 및 결정론적 폴링 타이밍 (`ADR-0003`)
- **`UART0` (`0x4000_2000`, 단방향 TX)**:
  - `+0x00 SR` (`R`, 리셋 `0x0000_0001`): bit 0 = `TX_READY` (`1`=전송 가능, `0`=전송 중).
  - `+0x04 TXDR` (`W`, 읽기 시 `0`): 하위 8비트(`bits [7:0]`) 쓰기 시 TX 바이트 전송 시작.
  - **결정론적 지연**: `TXDR` 쓰기 후 **~100 cycles**(`10 µs`) 동안 `TX_READY = 0`을 유지한 뒤 다시 `1`로 복귀한다. `TX_READY == 0`인 상태에서 `TXDR`에 연속 쓰기를 시도하면 새 바이트는 **드롭**되어 `SR` 폴링을 누락한 오답 코드가 자연스럽게 실패한다.
- **`ADC0` (`0x4000_3000`, 12-bit 소프트웨어 단일 변환)**:
  - `+0x00 CR` (`RW`, 리셋 `0x0000_0000`): `bits [3:0]` = `CH_SEL` (`0`=CP 양극성, `1`=PP 단극성, 미할당 채널은 `0` 반환), bit 4 = `START` (1 쓰기로 변환 시작, 자동 클리어).
  - `+0x04 SR` (`R`, 리셋 `0x0000_0000`): bit 0 = `EOC` (변환 완료 플래그; `START` 시 `0`, 완료 시 `1`, `DR` 읽기 시 `0`으로 클리어).
  - `+0x08 DR` (`R`, 리셋 `0x0000_0000`): `bits [11:0]` = 12-bit 변환 결과(`0 ~ 4095`).
  - **결정론적 지연 및 정수 선형 스케일**: `START` 쓰기 후 **~50 cycles**(`5 µs`) 뒤 `EOC = 1`이 세트되고 `DR`이 갱신된다.
    - `CH0 (CP 양극성)`: `0 V = 2048`, `1 LSB = 8 mV` (`mV = ((int32_t)raw - 2048) * 8`, `-16384 mV ~ +16376 mV` 비포화 커버).
    - `CH1 (PP 단극성)`: `0 V = 0`, `1 LSB = 1 mV` (`mV = (int32_t)raw`, `0 mV ~ 4095 mV`).

### 2. Build 2단계(`1-3` 해금) 및 비파괴 워크스페이스 규약 (`ADR-0002`, `ADR-0004`, `ADR-0006`)
- **`1-2` (Build 1단계 유지)**: `1-1`과 동일하게 읽기 전용 `mcu.h` 없이 원시 `volatile uint32_t *` MMIO 포인터로 `GPIO->IN`을 읽으며, 브리핑에서 규격 함수 시그니처(`bool gpio_read_aux(void)`)를 안내한다.
- **`1-3` ~ `1-5` (Build 2단계 진입)**:
  - 읽기 전용 시스템 오버레이 계층에 **`include/mcu.h`**(주변장치 베이스 주소 및 레지스터 구조체 포인터 `SYS`, `GPIO`, `UART0`, `ADC0` 정의 — 개별 비트필드 마스크·`TIM0` 상수·`ADC0` 환산 매크로는 미제공)와 단일 계약 헤더 **`include/ch1_contract.h`**(`gpio_*`, `uart0_*`, `adc0_*`, `post_run` 프로토타입)를 마운트한다.
  - 플레이어가 작성한 `src/main.c`는 어떠한 스테이지 전환에서도 절대 자동 수정·덮어쓰기하지 않는다. 대신 각 스테이지 브리핑/체크리스트에 **함수 스텁 복사 버튼**을 제공해 플레이어가 원하는 위치에 직접 붙여넣을 수 있게 한다.
- **`Verify` 라우팅**: `VerificationRunner`와 `BuildEngine`은 현재 활성 스테이지 ID(`1-1` ~ `1-5`)에 대응하는 C 검증 하네스를 선택해 `-e __verify_main`으로 링크·채점한다.

### 3. `.debug_line`/`.symtab` 스텝 디버거, MMIO·전역변수 워치 (`ADR-0001`, `ADR-0003`)
- **실행 제어 단위 (Lockstep 가상 시간 동기)**:
  - `Continue`: 브레이크포인트, `HardFault`, 또는 일시정지 요청까지 연속 실행.
  - `Source Step Into`: 현재 `.debug_line` 소스 줄과 다른 줄로 `PC`가 이동할 때까지(함수 내부 진입 포함) 단일 명령어 진행.
  - `Source Step Over`: 현재 콜 스택 깊이 이하에서 다른 소스 줄에 도달할 때까지 진행(자식 함수 호출은 내부 중단 없이 건너뜀; 재귀/루프 안전 상한 적용).
  - `Instruction Step (1 cycle)`: `RV32IM` 명령어 정확히 1개(`0.1 µs`) 실행.
- **거터 브레이크포인트**: CodeMirror 6 에디터 줄 번호 거터 클릭으로 `file:line` 브레이크포인트를 토글하며, `.debug_line` 매핑 주소와 동기화한다.
- **인터랙티브 32비트 MMIO & `.symtab` 전역변수 워치**:
  - 시뮬레이션 일시정지, 브레이크포인트 정지, `Verify` 실패 정지 또는 스냅샷 커서 선택 시 현재/스냅샷 레지스터 값을 `Reference Manual` 및 디버그 워치 패널의 32비트 비트필드에 실시간 대조·하이라이트한다.
  - `.symtab`의 데이터 심볼(주소·크기 기반)을 읽어 전역변수 워치 목록에 표시하며, 1/2/4바이트 스칼라는 `uint` / `int` / `hex` 포맷 토글을, 4바이트 초과 버퍼·구조체는 16진 바이트 덤프를 제공한다.

### 4. 플로팅 오실로스코프, 60Hz 피크 보존 스트리밍 & 읽기 전용 스냅샷 커서 (`ADR-0005`, `ADR-0006`)
- **해금 및 창 동작**: `1-2` 진입 시 잠금(`🔒`)이 해제되며, 자유 이동·최소화·**하단 마그네틱 스냅**(`Testbed` 무대 하단 정렬)을 지원한다. 창 좌표·스냅 상태는 `WorkbenchLayout`에 영속화된다.
- **60Hz Min-Max 피크 보존 데시메이션**: `Simulation Worker`는 매 16ms(`60 Hz`) 프레임마다 `SharedArrayBuffer` 없이 `Transferable` `TypedArray`로 디지털 상태 및 아날로그 Min/Max 버킷을 전송하여 `~5 µs` 단펄스나 UART TX 이벤트가 시각적으로 소실되지 않게 한다.
- **채널 순차 활성**:
  - `1-2`: 디지털 채널(`CONTACTOR_COIL`, `STATUS_LED`, `FAULT_LED`, `CONTACTOR_AUX`)
  - `1-3`: `UART_TX` 전송 이벤트 마커 추가
  - `1-4`: `CP_VOLT`, `PP_VOLT` 아날로그 전압 파형 채널 추가
- **읽기 전용 스냅샷 커서**: 경량 이벤트 링버퍼에 주기적·이벤트성(`GPIO` 변경, `UART` TX, `ADC` EOC, 브레이크포인트/실패) 스냅샷(`cycleCount`, `pc`, `MMIO`, 전역변수 메모리 슬라이스)을 기록한다. 정지 상태에서 과거 파형을 클릭하면 스냅샷 커서가 해당 사이클로 이동해 당시 소스 줄(`PC`)·`MMIO`·전역 워치를 읽기 전용으로 표시하며, `Continue`/`Step` 실행 재개는 항상 현재 정지 헤드 지점에서 진행된다.

### 5. 스테이지 `1-2`~`1-5` 커리큘럼 계약, Testbed 수동 프리셋 & 비차단 회귀 (`ADR-0002`, `ADR-0003`)
- **스테이지별 핵심 계약**:
  - `1-2. 접점 읽기`: `bool gpio_read_aux(void)` — `GPIO->IN` Pin 8(`CONTACTOR_AUX`) 입력 판독 및 `Aux` 토글 실시간 추적 검증.
  - `1-3. 시리얼 모니터 개통`: `void uart0_putc(char c)`, `void uart0_puts(const char *s)`, `void uart0_put_dec(int32_t v)` — `SR.TX_READY` 폴링 기반 문자열·부호 있는 정수 TX 검증. 클리어 시 에디터 하단 `UART0` 시리얼 모니터 영구 해금.
  - `1-4. 아날로그 세계`: `uint16_t adc0_read_raw(uint8_t ch)`, `int32_t adc0_read_cp_mv(void)`, `int32_t adc0_read_pp_mv(void)` — `CR`/`SR.EOC`/`DR` 폴링 및 부동소수점 없는 정수 `mV` 환산(`+12V/+9V/+6V/0V/-12V` CP 및 PP 분압 경계값 검증).
  - `1-5. Ch 1 Certification — 보드 자가진단(POST)`: `bool post_run(void)`
    1. `CONTACTOR_COIL = OFF` 상태에서 `AUX == 0` 확인(릴레이 고착 감지)
    2. `ADC0` CP 전압이 `+12V ± 1V` (`11000 ~ 13000 mV`) 범위인지 확인
    3. 결과에 따라 LED 제어(PASS: `STATUS_LED ON`, `FAULT_LED OFF` / FAIL: `STATUS_LED OFF`, `FAULT_LED ON`, `CONTACTOR_COIL OFF`)
    4. `UART0`로 정확히 `POST:PASS CP=<mv>\n` 또는 `POST:FAIL AUX=<0|1> CP=<mv>\n` 출력
    5. `1-5` `Verify`는 **`1-1` ~ `1-5` 누적 시나리오 전체**를 단일 코드베이스로 동시 검증해 통과 시 `Ch 1 Certification` 완료 기록.
- **비차단 회귀 배지**: `1-1` ~ `1-4`에서 `Verify` 실행 시 현재 스테이지 판정 직후 이미 통과한 Ch 1 스테이지들의 하네스를 자동 재점검하여 비차단 회귀 배지(통과/회귀 경고)를 `Tech Tree`와 상단 HUD에 갱신한다.
- **`Sandbox Run` Testbed 수동 입력 확장**: 기존 `Aux` 토글에 더해 **CP 전압 프리셋**(`+12V`, `+9V`, `+6V`, `0V`, `-12V`) 및 **PP 전압 프리셋**(예: 미연결 `3300 mV` / `13A` / `20A` / `32A` / `63A` 분압) 수동 조작을 추가한다.
- **`Reference Manual` Ch 1 완결**: `UART0`, `ADC0` 레지스터·비트필드, `CH0`/`CH1` 정수 환산 공식, Build 2단계(`mcu.h`) 및 `C & Build Guide` 해당 섹션을 해금 가능 상태로 완비한다.

## Testing Decisions (테스트 결정사항)

- 검증 기준: M1(`tests/core/*`, `tests/renderer/*`)의 Vitest 격리 환경 패턴을 계승하여, 가짜 컴파일러/CPU 스텁을 모킹하지 않고 공개 인터페이스를 통한 외부 관찰 동작을 Red-Green-Refactor TDD로 검증한다.
- **사전 합의된 테스트 심 (Pre-agreed Seams — 사용자 승인 완료, `/ticket-runner`가 추가 질의 없이 직접 사용)**:
  1. **`BuildEngine` + `SimulationSession` + `VerificationRunner` 통합 코어 심** *(실제 네이티브 `clang`/`ld.lld` + `InMemoryStorage`)*
     - Catches: Build 2단계 `mcu.h`·`ch1_contract.h` 컴파일/`-e __verify_main` 링킹 오류, `UART0`(100-cycle busy/드롭)·`ADC0`(50-cycle EOC/정수 스케일) 주변장치 버그, 브레이크포인트·`Step Over/Into/Instruction`·전역 워치·스냅샷 링버퍼·Min-Max 피크 보존 데시메이션 결함, `1-2`~`1-5` 골든/오답 C 채점 및 비차단 회귀 판정 오류.
     - Misses: Electron IPC 직렬화, `Simulation Worker` 메시지 브릿지, CodeMirror 거터·Canvas 2D 파형 렌더링 및 드래그/스냅 조작.
  2. **`WorkspaceVfs` & `WorkspacePersistence` + `CurriculumRegistry` 공개 인터페이스 심** *(`InMemoryStorage` / 임시 디렉터리 `LocalFsStorage`)*
     - Catches: `1-3` 읽기 전용 오버레이(`mcu.h`, `ch1_contract.h`) 쓰기 침범, 스테이지 전환 시 `src/main.c` 비파괴 보존 위반, 스테이지 해금·`Ch 1 Certification`·비차단 회귀 상태·플로팅 `Oscilloscope` 창 좌표 영속화/뷰포트 클램핑 오류.
     - Misses: 실제 DOM 포커스 및 브라우저 리사이즈 이벤트.
  3. **Workbench UI & `Simulation Worker` 통합 심** *(렌더러 `WorkbenchShell` + `SimulationClient`)*
     - Catches: 스테이지 전환·스텁 복사 버튼, 거터 브레이크포인트·디버거 컨트롤·전역 워치·MMIO 비트필드 하이라이트, 플로팅 오실로스코프 하단 스냅·스냅샷 커서 클릭 연동, `1-3` 완료 후 `UART0` 시리얼 모니터 영구 해금·로그 출력, Testbed CP/PP 프리셋 조작 및 비차단 회귀 배지 노출 누락.
     - Misses: OS별 미세 폰트 렌더링 및 실제 GPU 프레임 편차.
- 참고할 기존 테스트 패턴(Prior art): M1에서 확립된 `tests/core/`(`BuildEngine.test.ts`, `SimulationSession.test.ts`, `VerificationBuild.test.ts`, `VerificationRunner.test.ts`, `WorkspaceVfs.test.ts`, `WorkspacePersistence.test.ts`) 및 `tests/renderer/`(`SandboxTestbed.test.tsx`, `VerifyWorkflow.test.tsx`, `WorkbenchShell.test.tsx`) 패턴을 따른다.

## Out of Scope (범위 제외 사항)

- `IRQ_CTRL` · `TIM0` (`PSC`/`ARR`/`CCR`/`TRGO`) · `EXTI` · `WDT` 주변장치 및 Ch 2~5 스테이지 (M3~M5)
- 다중 `.c`/`.h` 파일 생성·분할, 보조 플로팅 에디터 Tear-off, Build 3단계 시각적 `Build Pipeline` UI 및 Build 4단계 `Make Subset Runner` (M3~M4)
- `Chapter Certification` 마일스톤 스냅샷 Diff/복원 UI, `schemaVersion` 업캐스터 외 `.zip` 백업 내보내기/가져오기, Steam 배포용 최종 패키징 (M5)

## Further Notes (기타 참고사항)

- **성능**: `SimulationSession`의 이벤트 스냅샷 링버퍼 및 오실로스코프 Min-Max 버킷 생성은 고정 크기 `TypedArray` 기반 Zero-GC 원칙을 유지하여 60Hz 스트리밍 중 프레임 드롭이 발생하지 않아야 한다.
- **비파괴 원칙**: 플레이어의 `src/main.c`는 어떤 경우에도 자동 수정하지 않으며, 모든 읽기 전용 헤더(`mcu.h`, `ch1_contract.h`)는 오버레이 VFS 계층에만 마운트한다.
