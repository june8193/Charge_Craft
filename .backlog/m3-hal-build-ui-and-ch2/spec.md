# Spec: M3 HAL 드라이버, Build 3단계 UI 및 Ch 2 완주

## Problem Statement (문제 정의)

M2에서 스텝 디버거, 플로팅 오실로스코프, `UART0`·`ADC0` 및 Ch 1(`1-1` ~ `1-5 POST`)이 완성되었으나, 현재 플레이어는 단일 `main.c` 자동 빌드(Build 1~2단계)와 폴링 방식 주변장치만 사용할 수 있다. 이로 인해 다중 `.h`/`.c` 모듈 분할과 전처리·컴파일·링킹 진단(Build 3단계), 선점형 인터럽트(`IRQ_CTRL`), `1 kHz` PWM(`TIM0`), 그리고 CP PWM 에지 과도구간(`~5 µs`)을 회피하는 `TIM0 TRGO ↔ ADC0` 위상 동기 샘플링을 학습하며 **Ch 2(`2-1` ~ `2-5 HAL 팩 인증` + 선택 보너스 `B1`)**를 완주할 수 없다.

## Solution (해결 방안)

다중 `.c`/`.h` 파일 생성·분할 편집 및 보조 플로팅 에디터 Tear-off, `[2. Build Pipeline]` 글래스 오버레이(컴파일·링킹 대상/플래그 설정, 읽기 전용 `Makefile` 미리보기, `.i`/`.o`/`.elf` 아티팩트 인스펙터), `IRQ_CTRL` + `crt0` 약한 심볼 C 벡터 테이블(`ISR_TIM0`, `ISR_ADC0`), `TIM0`(`PSC`/`ARR`/`CCR`/`TRGO`) 및 `ADC0` 하드웨어 트리거 확장, `Testbed` CP PWM `~5 µs` 에지 정착 과도구간 모델, 그리고 `2-1`~`2-5(Ch 2 Certification)` + 선택 보너스 `B1` 검증 시나리오를 수직 슬라이스로 구현하여 Ch 2 완주 루프를 완성한다.

## User Stories (사용자 스토리)

1. As a player, I want to create, rename, and delete `.c`/`.h` files in my workspace and tear off a secondary floating editor window, so that I can split my firmware into reusable HAL modules and view `.h` interfaces alongside `.c` implementations.
2. As a player in Build Stage 3 (`2-2` onward), I want to open the `[2. Build Pipeline]` glass overlay to configure `.c` → `.o` compilation targets, compiler flags (`-I`, `-D`, `-Wall`), and link targets while inspecting `.i` preprocessed output, `.o` symbol tables (`T`/`U`/`t`), `.elf` Flash/SRAM memory maps, and a read-only `Makefile` preview, so that I understand multi-file C compilation and linking before writing a `Makefile` myself.
3. As a player entering `2-1` and `2-2`, I want non-destructive starter files for preprocessing troubleshooting (missing include guards, macro collisions, `-I` path issues) and module splitting (`static`/`extern`, `undefined reference`, `multiple definition`) without overwriting my existing Ch 1 code, so that I can learn C build troubleshooting safely.
4. As a player unlocking optional bonus `B1` after `2-2`, I want to toggle `-O2` optimization to observe how missing `volatile` causes infinite polling loops and fix my HAL code, without `B1` blocking `Ch 2 Certification`, so that I internalize `volatile` semantics for MMIO and shared ISR state.
5. As a player entering `2-3`, I want to configure `TIM0` (`PSC=9`, `ARR=1000`, `CCR`) on the `10 MHz` clock to generate a `1 kHz` CP PWM waveform and handle periodic `ISR_TIM0` interrupts via `IRQ_CTRL` and `__enable_irq()`/`__disable_irq()`, so that I can drive EVSE PWM duty cycles with deterministic timing.
6. As a player entering `2-4`, I want to observe `~5 µs` CP PWM edge settling transients via non-synchronized polling and eliminate misreads by using `TIM0 TRGO` hardware triggers to fire `ADC0` conversions and `ISR_ADC0` in the stable positive and negative PWM plateaus, so that I can reliably sample bipolar CP peaks.
7. As a player in `2-5`, I want to pass `Ch 2 Certification — 나만의 HAL 팩 완성` (`ch2-cert`) across all cumulative Ch 2 HAL contracts and see a non-blocking Ch 2 regression badge on `Verify`, so that my modular HAL pack is verified ready for Ch 3.

## Implementation Decisions (구현 결정사항)

### 1. M3 주변장치 규격 (`IRQ_CTRL`, `TIM0`, `ADC0` TRGO 확장) 및 준물리 모델 (`ADR-0003`)
- **`IRQ_CTRL` (`0x4000_4000`) 및 C 벡터 테이블**:
  - `+0x00 IER` (`RW`, 리셋 `0`): 인터럽트 활성화 비트마스크 (bit 0 = `TIM0`, bit 1 = `ADC0`; 후속 마일스톤용 비트 예약).
  - `+0x04 IPR` (`RW1C`, 리셋 `0`): 인터럽트 펜딩 비트마스크 (`1` 쓰기로 클리어).
  - `+0x08 PRIO0` (`RW`, 리셋 `0`): 주변장치별 우선순위(낮은 숫자가 높은 우선순위, 기본 동순위 시 고정 번호 우선).
  - `+0x0C GIE` (`RW`, 리셋 `0`): 전역 인터럽트 활성화(bit 0 = `1`일 때 활성; `include/mcu.h`가 `__enable_irq()` / `__disable_irq()` 인라인 헬퍼 제공).
  - **선점형 디스패치 & `crt0` 약한 심볼**: 가상 MCU 코어는 매 명령어 경계에서 `GIE == 1`이고 `(IER & IPR) != 0`인 최고 우선순위 IRQ를 확인한다. 현재 실행 중인 컨텍스트보다 우선순위가 높으면 현재 `PC`·레지스터 컨텍스트를 스택/트랩 프레임에 보존하고 `crt0` 벡터 테이블의 약한 심볼(`ISR_TIM0`, `ISR_ADC0` 등, 미정의 시 기본 무한 대기 또는 안전 리턴 스텁)로 점프하며, ISR 복귀 시 중단된 컨텍스트로 정확히 복귀한다.
- **`TIM0` (`0x4000_5000`, PWM & `TRGO` 위상 동기 트리거)**:
  - `+0x00 CR` (`RW`, 리셋 `0`): `EN` (bit 0), `PWM_EN` (bit 1: `0`=고정 DC 출력, `1`=PWM 출력), `TRGO_MODE` (bits [3:2]: `00`=비활성, `01`=Update/Period 시작, `10`=Compare/Low 구간 진입 등 위상 지정), `DIR`/극성 또는 DC 레벨 제어 비트.
  - `+0x04 PSC` (`RW`, 리셋 `0`): 16-bit 프리스케일러 (`tick = (PSC + 1)` 코어 사이클; `10 MHz`에서 `PSC = 9` → `1 µs` 틱).
  - `+0x08 ARR` (`RW`, 리셋 `1000`): 자동 리로드 주기 (`ARR = 1000`, `PSC = 9` → `1000 µs = 1 kHz`).
  - `+0x0C CCR` (`RW`, 리셋 `500`): 비교 일치값 (`0 ~ ARR`, 듀티 `CCR / ARR`).
  - `+0x10 SR` (`RW1C`, 리셋 `0`): `UIF` (bit 0, 주기 업데이트 플래그), `CCIF` (bit 1, 비교 일치 플래그).
  - `+0x14 IER` (`RW`, 리셋 `0`): `UIE` (bit 0), `CCIE` (bit 1). 조건 충족 시 `IRQ_CTRL`의 `TIM0` IRQ 라인을 세트한다.
  - `+0x18 CNT` (`R`, 리셋 `0`): 현재 카운터 값.
- **`ADC0` (`0x4000_3000`) 하드웨어 트리거 확장**:
  - `+0x00 CR` 확장: `TRIG_SRC` (bits [7:6]: `00`=소프트웨어 `START`, `01`=`TIM0_TRGO` 에지/위상 트리거), `EOCIE` (bit 5: 변환 완료 인터럽트 활성화).
  - `TIM0 TRGO` 이벤트 발생 시 `ADC0`가 자동으로 `~50 cycles`(`5 µs`) 변환을 시작하고, 완료 시 `SR.EOC = 1` 및 `EOCIE == 1`이면 `IRQ_CTRL`의 `ADC0` IRQ를 발생시킨다.
- **`Testbed` CP PWM `~5 µs` 에지 정착 과도구간 모델**:
  - `TIM0`이 PWM 출력(`PWM_EN = 1`)으로 구동 중일 때, High(`+V_pos`, 예: `+12V`/`+9V`/`+6V`) ↔ Low(`-12V`) 전이 직후 **`~50 cycles`(`5 µs`)** 동안 CP 아날로그 전압이 즉각 계단 변화하지 않고 결정론적 과도 슬루/링잉 구간을 거친다.
  - 따라서 에지 직후 `5 µs` 이내에 비동기 폴링으로 `ADC0`를 샘플링하면 과도기 오독 값이 측정되며, `TIM0 TRGO`로 안정된 High/Low 중앙 구간(에지 이후 `5 µs` 경과)을 트리거하면 정확한 양/음 피크 전압이 캡처된다.

### 2. 다중 파일 VFS·에디터 Tear-off & Build 3단계 파이프라인 UI (`ADR-0004`, `ADR-0005`, `ADR-0006`)
- **다중 `.c`/`.h` 파일 워크스페이스**:
  - 플레이어는 폴더 트리에서 `src/` 및 `include/` 하위 `.c`/`.h` 파일을 생성·이름변경·삭제할 수 있다(읽기 전용 시스템 오버레이 경로는 보호됨).
  - 각 파일은 `WorkspaceVfs`에서 단조 증가 `mtimeSeq`를 유지하며 `WorkspacePersistence`에 영속 저장된다.
- **보조 플로팅 에디터 Tear-off**:
  - 메인 에디터 탭에서 Tear-off 액션을 통해 보조 플로팅 에디터 창(`secondaryEditor`)을 열 수 있으며, 드래그·최소화·닫기·열린 파일 상태가 `WorkbenchLayout`에 영속화된다.
- **다중 파일 분할 컴파일·링킹 (`BuildEngine` & `CompilerToolchain`)**:
  - Build Configuration 모델은 활성 컴파일 대상 `.c` 목록, 컴파일러 플래그(`-I` 경로 목록, `-D` 매크로 정의, `-Wall`, 최적화 레벨 `-O0` 또는 `-O2`), 링크 대상 `.o` 목록을 관리한다.
  - 각 `.c` 파일은 독립적으로 전처리(`.i`) 및 컴파일(`.o`)되며, `crt0`(및 검증 시 하네스)와 함께 `ld.lld`로 최종 `.elf`에 링크된다.
  - `ElfParser`는 `.o` 오브젝트 파일의 심볼 테이블(`T` 전역 정의, `U` 미정의 외부 참조, `t` 정적 심볼)과 `.elf` 섹션별(`.text`, `.rodata`, `.data`, `.bss`) Flash/SRAM 점유량을 파싱해 인스펙터에 제공한다.
- **`[2. Build Pipeline]` 글래스 오버레이**:
  - 상단 HUD 모드 전환(`Lab & Code` ↔ `Build Pipeline`)은 `2-2` 이전에는 잠금(`🔒`)으로 노출되고, `2-2` 진입 시 해금된다.
  - 오버레이 내부에서 `.c` → `.o` 컴파일 대상 및 플래그(`-I`, `-D`, `-Wall`, 보너스 `B1` 해금 시 `-O2` 토글), 링크 포함 `.o` 토글을 조작할 수 있으며, 조작 결과는 **읽기 전용 `Makefile` 자동 미리보기**로 실시간 렌더링된다.
  - 각 `.i` / `.o` / `.elf` 노드를 클릭하면 전처리 결과, `.o` 심볼 가시성(`T`/`U`/`t`), `.elf` Flash/SRAM 메모리 맵을 검사할 수 있다.

### 3. 스테이지 `2-1`~`2-5` + `B1` 커리큘럼 계약 & 비파괴 추가 배포 (`ADR-0002`, `ADR-0004`)
- **Tech Tree 갱신**: Ch 2 노드를 `2-1` → `2-2` → (`b1` 선택 분기) / `2-3` → `2-4` → `2-5(ch2-cert)` 토폴로지로 구성한다. `b1`은 `2-2` 클리어 시 해금되나 `ch2-cert`의 선행 조건 및 누적 회귀 대상에서는 제외된다.
- **비파괴 추가 배포(Additive Injection)**:
  - `2-1` 또는 `2-2` 최초 진입 시 플레이어의 기존 파일(`src/main.c` 등)은 절대 덮어쓰지 않고, 해당 스테이지의 트러블슈팅용 스타터 파일(예: 헤더 가드/매크로 충돌 연습용 헤더/소스)을 **아직 존재하지 않을 때만** 워크스페이스에 추가한다.
- **스테이지별 핵심 목표 및 계약**:
  - `2-1. 깨진 헤더 고치기 (전처리 트러블슈팅)`: 헤더 가드(`#ifndef`/`#pragma once`) 누락, 매크로 충돌, `-I` 인클루드 경로 누락이 포함된 스타터 코드를 `.i` 인스펙터와 진단 카드로 진단·수정해 클린 빌드 및 검증 통과.
  - `2-2. 모듈 쪼개기와 링킹 (Build 3단계 UI 해금)`: `main.c`에서 HAL 모듈(`.h`/`.c`)을 분할하고 `[2. Build Pipeline]` UI에서 다중 `.c` 컴파일·링킹을 구성하며 `static`/`extern`, `undefined reference`, `multiple definition` 해결.
  - `⭐ B1. -O2 최적화와 volatile의 배신` (`2-2` 이후 선택 분기): `-O2` 플래그 활성화 시 `volatile`이 누락된 MMIO/공유 변수 폴링이 무한 루프로 최적화되는 현상을 관찰하고 `volatile` 수정으로 통과.
  - `2-3. 1kHz 심장박동 (TIM0 PWM & ISR_TIM0)`: `TIM0` `PSC=9`, `ARR=1000`으로 `1 kHz` PWM(`CCR` 듀티 제어, DC↔PWM 전환) 및 `IRQ_CTRL` + `ISR_TIM0` 주기 카운트/콜백 구현.
  - `2-4. 5µs의 함정 (TIM0 TRGO ↔ ADC0 위상 동기)`: `~5 µs` 에지 정착 과도구간을 회피하여 `TIM0 TRGO` + `ISR_ADC0`로 `1 kHz` CP PWM의 양전압 피크 및 음전압(`-12V`) 피크를 정밀 분리 캡처.
  - `2-5. Ch 2 Certification — 나만의 HAL 팩 완성` (`ch2-cert`): 읽기 전용 `include/ch2_contract.h` 계약 전체(`TIM0`, `IRQ_CTRL`, `TIM0 TRGO ↔ ADC0` 양/음 피크 캡처)를 단일 다중 파일 HAL 코드베이스로 동시 통과하고 Ch 2 비차단 회귀 배지를 갱신한다.
- **`Reference Manual` Ch 2 완비**: `IRQ_CTRL`, `TIM0`, `ADC0 TRGO` 레지스터·비트필드 명세 및 `C & Build Guide`(전처리/헤더 가드, 분할 컴파일·링킹·`T`/`U`/`t` 심볼, `-O2` & `volatile`) 섹션을 해금 가능 상태로 제공한다.

## Testing Decisions (테스트 결정사항)

- 검증 기준: M1~M2의 Vitest 격리 환경 패턴을 계승하여, 실제 네이티브 `clang`/`ld.lld`와 결정론적 `RV32IM` 시뮬레이터를 사용해 공개 인터페이스 기준의 외부 관찰 동작을 Red-Green-Refactor TDD로 검증한다.
- **사전 합의된 테스트 심 (Pre-agreed Seams — `/ticket-runner`가 추가 질의 없이 직접 사용)**:
  1. **`BuildEngine` + `ElfParser` + `CompilerToolchain` 다중 파일 빌드 심** *(실제 네이티브 `clang`/`ld.lld` + `WorkspaceVfs`)*
     - Catches: 다중 `.c` → `.o` 분할 컴파일 및 링킹 오류, `-I`/`-D`/`-Wall`/`-O2` 플래그 전달 누락, `undefined reference`/`multiple definition` 진단 매핑 오류, `.i` 전처리 출력·`.o` 심볼(`T`/`U`/`t`)·`.elf` Flash/SRAM 섹션 파싱 결함.
     - Misses: Electron IPC 직렬화 및 `[2. Build Pipeline]` 캔버스/DOM 레이아웃.
  2. **`SimulationSession` + `VerificationRunner` 인터럽트·타이머·준물리 심** *(실제 ELF 실행 + `PeripheralBus`)*
     - Catches: `IRQ_CTRL` 우선순위/선점/중첩 복귀 오류, `crt0` 약한 심볼 C 벡터 디스패치 결함, `TIM0` `PSC`/`ARR`/`CCR`/`TRGO` 타이밍 오차, `~5 µs` CP 에지 과도구간 모델 누락 또는 `TIM0 TRGO ↔ ADC0` 위상 동기 오독, `2-1`~`2-5` + `B1` 골든/오답 C 펌웨어 판정 및 Ch 2 비차단 회귀 오류.
     - Misses: React UI 상태 바인딩 및 오실로스코프 Canvas 2D 픽셀 렌더링.
  3. **`WorkspaceVfs` & `WorkspacePersistence` + `CurriculumRegistry` + `WorkbenchLayout` 상태 심** *(`InMemoryStorage` / 임시 디렉터리)*
     - Catches: 다중 `.c`/`.h` 생성·이름변경·삭제 시 `mtimeSeq` 및 읽기 전용 오버레이 보호 위반, `2-1`/`2-2` 비파괴 추가 배포 위반(기존 사용자 파일 덮어쓰기), `BuildConfiguration` 및 `secondaryEditor` Tear-off 창 좌표 영속화 오류, Ch 2 테크트리 해금·`B1` 인증 제외 규칙 위반.
     - Misses: 실제 OS 창 리사이즈 및 포인터 드래그 이벤트.
  4. **Workbench UI & `SimulationClient` 통합 심** *(렌더러 `WorkbenchShell` + `BuildPipelineOverlay` + `FloatingOscilloscope`)*
     - Catches: 폴더 트리 다중 파일 조작 및 보조 에디터 Tear-off 동작 누락, `[2. Build Pipeline]` 해금/잠금·플래그 토글·읽기 전용 `Makefile` 미리보기·`.i`/`.o`/`.elf` 인스펙터 불일치, `1 kHz` PWM 오실로스코프 파형 표시 및 Ch 2 회귀 배지/시나리오 진단 표시 누락.
     - Misses: OS별 미세 폰트 렌더링 및 GPU 프레임 타이밍 편차.
- 참고할 기존 테스트 패턴(Prior art): `tests/core/`(`BuildEngine.test.ts`, `SimulationSession.test.ts`, `VerificationRunner.test.ts`, `WorkspaceVfs.test.ts`, `CurriculumRegistry.test.ts`), `tests/main/`(`CompilerToolchain.test.ts`), `tests/renderer/`(`WorkbenchShell.test.tsx`, `VerifyWorkflow.test.tsx`, `OscilloscopeWorkflow.test.tsx`).

## Out of Scope (범위 제외 사항)

- 플레이어가 직접 `Makefile`을 편집하는 Build 4단계 SSOT 전환 및 `Make Subset Runner` (M4)
- 물리 핀·파형 Seam 단독 채점 승계 및 EVSE CP/PP 프로토콜(`3-1`~`3-4`, `B2`) (M4)
- `EXTI` · `WDT` · `2단계 Fault Latch` · Ch 4~5 및 Steam 배포용 최종 패키징 (M5)

## Further Notes (기타 참고사항)

- **결정론 및 비파괴 원칙**: `~5 µs` CP PWM 에지 과도구간은 `Math.random()` 없이 사이클 경과량 기반의 순수 결정론적 함수로 모델링한다. 스테이지 진입 시 추가되는 파일은 기존 플레이어 파일이 없을 때만 주입하며 절대 덮어쓰지 않는다.
