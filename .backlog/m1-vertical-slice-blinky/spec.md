# Spec: M0+M1 데스크톱 기반 구축 및 스테이지 1-1(비트와 LED) 수직 슬라이스

## Problem Statement (문제 정의)

`Charge Craft` MVP의 도메인 용어(`GLOSSARY.md`), 7개 아키텍처 결정(`ADR-0001`~`ADR-0007`), 커리큘럼 및 UI/UX 프로토타입(`Variant D`)은 모두 확정되었으나 실제 실행 가능한 코드베이스는 0줄 상태다. 에뮬레이터, 컴파일러 연동, UI를 수평 레이어로 분리해 먼저 완성하려 하면 가장 위험한 접합부(네이티브 `clang`/`ld.lld` 크로스 컴파일, `RV32IM` ELF 로딩 및 `HardFault` 보호, `Simulation Worker` 60Hz 프레임 스트리밍, `-e __verify_main` 채점 하네스, 플로팅 멀티윈도우 조작감)의 통합 결함이 후반에 드러나게 된다.

## Solution (해결 방안)

Electron 데스크톱 앱 실행부터 플레이어의 단일 지속 C 워크스페이스(`src/main.c`) 편집·로컬 영속 저장 → 포터블 네이티브 `clang`/`ld.lld` 자동 빌드 → `10 MHz` `RV32IM` `Virtual MCU` 및 풀스크린 `Testbed` 실시간 구동 → 플로팅 `Reference Manual`(`Datasheet`) 열람 → 스테이지 **`1-1. 비트와 LED`** 자동 검증(`Verify`) 통과 및 실패 정지 진단까지 전 계층을 한 번에 관통하는 첫 플레이 가능 수직 슬라이스를 구축한다.

## User Stories (사용자 스토리)

1. As a player, I want to launch the `Charge Craft` desktop app and see a 100% fullscreen `Testbed` board with a draggable, minimizable, left-snappable VS Code-style floating editor (`src/main.c`) and a `Peek` transparency toggle, so that I can edit firmware while keeping the hardware bench visible.
2. As a player, I want my edits in `src/main.c` and my floating window layout coordinates to persist atomically across app restarts (with viewport clamping on resize) without overwriting my code, so that my persistent firmware workspace never loses progress.
3. As a player starting in Chapter 1, I want upcoming tools and workspace features (`Build Pipeline 🔒`, `Oscilloscope 🔒`, `UART0 🔒`, `include/ 🔒`, `+ New File 🔒`, `Makefile 🔒`, `회귀 추적 🔒`) to appear as locked slots with unlock milestones, so that I immediately understand the full `Abstraction Ladder` roadmap.
4. As a player, I want to build my `src/main.c` in Build Stage 1 (automatic single-file build) using a bundled native RISC-V `clang`/`ld.lld` toolchain and inspect preprocessing output (`.i`) and Flash/SRAM usage, so that I experience real Freestanding C compilation from stage 1.
5. As a player, when compilation or linking fails, I want the editor's bottom dual-view diagnostics drawer to open automatically with raw Clang/LLD logs, a structured diagnostic card, one-click jump to `file:line`, and a deep-link to the `Reference Manual`, so that I can diagnose real C build errors myself.
6. As a player, I want to run my firmware in `Sandbox Run` (`Run`/`Pause`/`Reset`, speed control, `Aux` input toggle) on a deterministic `10 MHz` `Virtual MCU` inside a `Simulation Worker`, so that `while(1)` loops drive the `Testbed` Status LED, Fault LED, and Contactor Coil smoothly at 60Hz without freezing the UI, and invalid memory accesses immediately trap with `HardFault` pointing to the offending source line.
7. As a player, I want to open a floating `Reference Manual` (`Datasheet`) with 3 tabs (Virtual MCU Datasheet, IEC 61851-1 & Testbed Spec, C & Build Guide), locked future sections, keyword search, interactive 32-bit `SYS`/`GPIO` bitfield documentation, stage `1-1` briefing/checklist, and penalty-free 3-tier on-demand hints (without full C solution code), so that I can solve `1-1` using raw `volatile uint32_t *` MMIO access on my own.
8. As a player, I want to run `Verify` on stage `1-1. 비트와 LED` to check bit-safe `GPIO` pin control via `-e __verify_main`, halt immediately at the first failing cycle with a diagnostic card and `Datasheet` deep-link when adjacent bits are clobbered or pins mismatch, and persist my stage clear status in the Tech Tree when all scenarios pass.

## Implementation Decisions (구현 결정사항)

### 1. Deep Module 아키텍처 및 의존성 격리 (`ADR-0006`, `ADR-0007`)
- 모든 코어 모듈(`WorkspaceVfs`, `WorkspacePersistence`, `BuildEngine`, `SimulationSession`, `VerificationRunner`, `CurriculumRegistry`)은 DOM, `Worker`, Electron 전역 객체에 의존하지 않는 순수 TypeScript Deep Module로 구현한다.
- 런타임 Adapter는 3곳으로 격리한다:
  - **Electron Main Process**: `CompilerToolchain` 네이티브 프로세스 Adapter(`execFile` 인자 배열 직접 호출, 셸 미경유) 및 `LocalFsStorage` 원자적 로컬 파일 Adapter(IPC 경유).
  - **Renderer `Simulation Worker` (단일 워커)**: `SimulationSession` 및 `VerificationRunner` 실행, 16ms(60Hz) 주기 `SimulationFrameDelta`(`Transferable`) 전송.
  - **Renderer React Workbench**: 풀스크린 `Testbed` 보드 뷰(고주파 프레임 직접 구독), CodeMirror 6 기반 VS Code형 메인 플로팅 에디터, 플로팅 `Datasheet`, 상단 HUD 모드 전환(`[1. Lab & Code]`, `[🔒 2. Build Pipeline]`, `[3. Tech Tree & Cert]`), 저주파 `WorkbenchStore`.

### 2. 네이티브 RISC-V `clang`/`ld.lld` 사이드카 및 Freestanding 런타임 (`ADR-0001`, `ADR-0007`)
- 고정 버전 공식 포터블 LLVM(`clang`, `ld.lld`)을 프로젝트 로컬 사이드카 캐시에 자동 준비하는 멱등 셋업 스크립트를 제공하고, 탐색 우선순위는 `CHARGECRAFT_LLVM_BIN` 환경변수 → 로컬/번들 사이드카 디렉터리 → 시스템 `PATH` 폴백 순으로 고정한다.
- 컴파일 타겟 플래그는 `--target=riscv32-unknown-elf -march=rv32im -mabi=ilp32 -ffreestanding -nostdlib -g -O0`을 기본으로 사용한다.
- 읽기 전용 시스템 오버레이 계층은 Freestanding 표준 헤더(`<stdint.h>`, `<stdbool.h>`, `<stddef.h>`, `<limits.h>`), `crt0`(일반 실행 `_start -> main`), `crt0_verify`(검증 실행 `__verify_main`), 기본 링커 배치(`Flash 0x0800_0000 256KB`, `SRAM 0x2000_0000 64KB`, `_stack_top = 0x2001_0000`)를 제공한다.
- `1-1`에서는 [09-in-game-reference-and-onboarding.md](../../done/mvp-game-design/issues/09-in-game-reference-and-onboarding.md) 정책에 따라 `mcu.h`를 아직 마운트하지 않는다(`1-3` 해금).

### 3. `Virtual MCU` 메모리 맵 및 `1-1` 주변장치 규격 (`ADR-0003`)
- 메모리 권한 보호(위반 시 즉시 `HardFault` 트랩 및 `.debug_line` 기반 `PC` → `file:line` 매핑):
  - `0x0000_0000 ~ 0x07FF_FFFF`: 미매핑 예약 (`HardFault` on R/W/X)
  - `0x0800_0000 ~ 0x0803_FFFF`: `Flash` 256 KB (`R-X`; 쓰기 시 `HardFault`)
  - `0x2000_0000 ~ 0x2000_FFFF`: `SRAM` 64 KB (`RW-`; 실행 페치 또는 범위 초과 시 `HardFault`)
  - `0x4000_0000 ~ 0x4000_FFFF`: `MMIO` (`RW-`, 32비트 워드 정렬; 미할당 주소 접근 시 `HardFault`)
- M1 탑재 주변장치 및 레지스터 오프셋(확정 계약):
  - **`SYS` (`0x4000_0000`)**: `+0x00 RST_SR` (`R/W1C`, POR 시 bit 0 = `1`), `+0x04 CYCLE_LO` (`R`), `+0x08 CYCLE_HI` (`R`)
  - **`GPIO` (`0x4000_1000`)**: `+0x00 DIR` (`RW`, `1`=Output/`0`=Input), `+0x04 OUT` (`RW`), `+0x08 IN` (`R`, Testbed 입력 및 활성 출력 반영), `+0x0C BSRR` (`W`, 읽기 시 `0`; bits `[15:0]`=Set, bits `[31:16]`=Reset, 동시 세팅 시 Set 우선)
  - **핀 배정**: `Pin 0` = `CONTACTOR_COIL` (Output), `Pin 1` = `STATUS_LED` (Output), `Pin 2` = `FAULT_LED` (Output), `Pin 8` = `CONTACTOR_AUX` (Input)
- 실행 모델: `10 MHz` 고정 클럭(`CPI = 1`, `1 cycle = 0.1 µs`), Zero-GC `TypedArray` 기반 순수 TS `RV32IM` 인터프리터 + `Testbed` 단일 Lockstep 루프.

### 4. 스테이지 `1-1` 채점 계약 (`-e __verify_main`) 및 `ebreak` 리포팅 (`ADR-0002`, `ADR-0006`)
- `1-1` 스타터 `src/main.c`는 `Sandbox Run`용 `int main(void)`와 함께 규격 함수 스텁(`gpio_init_outputs`, `gpio_set_status_led`, `gpio_set_fault_led`, `gpio_set_contactor_coil`)을 비파괴 최초 1회 배포한다.
- `Verify` 실행 시 플레이어 소스를 변형하지 않고 `main.o` + `verify_harness_1_1.o` + `crt0_verify.o`를 `ld.lld -e __verify_main`으로 링크한다.
- 검증 하네스는 무관한 `GPIO` 비트를 사전에 세팅한 상태에서 플레이어 함수를 순차 호출하여 ① 방향(`DIR`) 설정, ② 개별 LED/컨택터 코일 ON/OFF, ③ 인접 비트 무훼손(비트 마스킹·원자적 `BSRR` 준수)을 검증한다.
- 통과/실패 보고는 플레이어 MMIO 공간을 오염시키지 않도록 `crt0_verify`의 RISC-V `ebreak` 규약(`a0`: pass/fail 상태, `a1`: scenarioId, `a2`: expected, `a3`: actual)으로 처리하며, 실패 `ebreak` 또는 `HardFault`/사이클 타임아웃 시 즉시 실행을 정지해 당시 `GPIO`/`Testbed` 상태와 진단 카드를 반환한다.

### 5. 영속화 스키마 및 워크벤치 상태 (`ADR-0005`, `ADR-0006`, 프로토타입 `Variant D` 확정안)
- `SaveEnvelope` (`schemaVersion: 1`): 플레이어 쓰기 계층 파일 맵(`path`, `content`, `mtimeSeq` — 단조 증가 정수, `.i`/`.o`/`.elf` 바이너리 제외), 스테이지 클리어 상태(`stageProgress`), 플로팅 창 좌표·열림/최소화·`zIndex` 상태(`workbenchLayout`).
- 로드 및 창 리사이즈 시 플로팅 창 좌표는 현재 뷰포트 안으로 자동 클램핑한다.

## Testing Decisions (테스트 결정사항)

- 검증 기준: 내부 구현 세부사항이나 가짜 컴파일러/CPU 스텁 모킹을 지양하고, 공개 인터페이스를 통한 사용자 관점의 외부 관찰 동작을 Vitest 격리 환경(임시 디렉터리 및 인메모리)에서 Red-Green-Refactor TDD로 검증한다.
- **사전 합의된 테스트 심 (Pre-agreed Seams — 사용자 승인 완료, `/ticket-runner`가 추가 질의 없이 직접 사용)**:
  1. **`BuildEngine` + `SimulationSession` + `VerificationRunner` 통합 코어 인터페이스 (실제 네이티브 `clang`/`ld.lld` + `InMemoryStorage` 연결)**
     - Catches: Freestanding C 전처리·컴파일·`-e __verify_main` 링킹 오류, ELF/`.debug_line` 파싱 오류, `10 MHz` `RV32IM` 명령어·메모리 보호(`HardFault`)·`SYS`/`GPIO`(`DIR`/`OUT`/`IN`/`BSRR`) 동작 버그, 스테이지 `1-1` 골든/오답 펌웨어 판정 및 첫 실패 사이클 정지 회귀.
     - Misses: Electron 프로세스 간 IPC 직렬화, `Simulation Worker` 메시지 브릿지, React/CodeMirror/Canvas 화면 렌더링.
  2. **`WorkspaceVfs` & `WorkspacePersistence` 공개 인터페이스 (임시 디렉터리 `LocalFsStorage` 및 `InMemoryStorage` Adapter)**
     - Catches: 읽기 전용 시스템 오버레이 파일 수정 침범, 플레이어 소스 비파괴 보존 위반, `mtimeSeq` 단조 증가 누락, 원자적 파일 저장/복원 손상, 해상도 변경 시 플로팅 창 좌표 뷰포트 클램핑 오류 및 경로 탈출 버그.
     - Misses: 실제 마우스 드래그 이벤트 및 CodeMirror 에디터 DOM 포커스 동작.
  3. **Workbench UI & Electron IPC / `Simulation Worker` 통합 심 (렌더러-워커-메인 브릿지 검증)**
     - Catches: 플로팅 창 열기/닫기/스냅/`Peek` 및 `🔒` 잠금 슬롯 노출 누락, 컴파일/검증 실패 시 하단 진단 드로어 자동 펼침·에디터 줄 점프·`Datasheet` 딥링크 단절, `Simulation Worker` 60Hz 프레임 수신에 따른 `Testbed` LED/컨택터 상태 반영 누락.
     - Misses: OS별 미세 폰트 렌더링 및 GPU 가속 프레임 편차.
- 참고할 기존 테스트 패턴(Prior art): 그린필드 레포이므로 기존 테스트 없음. 티켓 `01`에서 Vitest 격리 테스트 패턴과 커맨드를 확립한다.

## Out of Scope (범위 제외 사항)

- `UART0`·`ADC0`·`TIM0`·`IRQ_CTRL`·`EXTI`·`WDT` 주변장치 및 `1-2` 이후 스테이지 (M2~M5)
- 소스 줄 단위 브레이크포인트/스텝 디버거, 플로팅 오실로스코프 파형 뷰어 및 읽기 전용 스냅샷 커서 (M2)
- 다중 파일 분할 생성, 보조 에디터 창 Tear-off, Build 3단계 시각적 `Build Pipeline` 편집 UI 및 Build 4단계 `Make Subset Runner` (M3~M4)
- `Chapter Certification` 마일스톤 스냅샷 Diff/복원 UI, `.zip` 가져오기/내보내기, Steam 배포용 인스톨러 패키징 (M5)

## Further Notes (기타 참고사항)

- **보안**: Electron 렌더러는 `contextIsolation: true`, `nodeIntegration: false`를 강제한다. `CompilerToolchain`은 셸(`cmd.exe`/`sh`)을 경유하지 않고 `execFile`로 인자 배열을 직접 전달하며, `WorkspaceVfs`와 `LocalFsStorage`는 `..`·절대 경로 등 프로젝트 루트 탈출 경로를 거부한다.
- **성능**: `SimulationSession` 실행 루프는 틱당 동적 객체 할당을 피하는 Zero-GC `TypedArray` 기반으로 작성하며, React 상태 갱신은 `Testbed` 고주파 60Hz 렌더링과 분리해 UI 반응성을 유지한다.
