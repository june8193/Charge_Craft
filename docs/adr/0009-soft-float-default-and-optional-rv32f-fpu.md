# 베어메탈 RV32IM + Soft-Float 기본 지원 및 선택적 단정밀도 FPU(RV32F, ilp32 ABI) 확장

Status: accepted (extends [ADR-0001](./0001-rv32im-elf-emulation-for-virtual-mcu.md), [ADR-0007](./0007-desktop-only-electron-and-native-llvm-sidecar.md))

[ADR-0001](./0001-rv32im-elf-emulation-for-virtual-mcu.md)과 [ADR-0007](./0007-desktop-only-electron-and-native-llvm-sidecar.md)에서 확정한 베어메탈 `RV32IM` ELF 에뮬레이션 및 네이티브 Clang/LLD 사이드카 아키텍처 위에서, 기본 타겟은 **순수 `RV32IM`(`ilp32` ABI) + Soft-Float 빌트인 런타임 링크**를 유지하되 **선택적 단정밀도 하드웨어 FPU 확장(`-march=rv32imf -mabi=ilp32`)**을 동일 `ilp32` ABI 위에서 지원한다. 배정밀도 `RV32D` 명령어는 의도적으로 구현하지 않는다.

## Considered Options

- **전 구간 Soft-Float만 유지 (`RV32F` 미구현) (기각)**: 링크 오류는 해소되지만, 실무 MCU 라인업(예: FPU 없는 Cortex-M0+ 급 vs 단정밀도 FPU 탑재 Cortex-M4F/M7 급) 간의 사이클·Flash 용량 격차 및 단정밀도 FPU 환경에서의 `double` 암묵적 승격(`0.85` vs `0.85f`) 성능 함정을 시뮬레이터로 직접 체감·비교할 수 없다.
- **`ilp32f` 하드웨어 부동소수점 ABI 별도 멀티라이브러리 분리 (기각)**: `-mabi=ilp32`와 `-mabi=ilp32f` 간 오브젝트 파일·빌트인 아카이브(`libclang_rt.builtins.a`) 호환이 깨져 이중 런타임 패키징과 링커 분기 복잡도가 불필요하게 증가한다.
- **`RV32D` 배정밀도 하드웨어 FPU까지 함께 구현 (기각)**: 교육 목표인 "단정밀도 FPU 칩에서 `f` 접미사 누락 시 `double` 연산이 Soft-Float로 폴백되어 성능이 급락하는 현상"을 재현할 수 없게 된다.
- **`RV32IM` + Soft-Float 기본 유지 & 선택적 `RV32F`(`ilp32` ABI, `RV32D` 제외) 확장 (채택)**:
  1. 모든 스테이지에서 압축 명령어(`RV32C`)가 배제된 순수 `RV32IM`(`ilp32`) Soft-Float 런타임을 자동 링크해 `float`/`double` 연산이 기본 동작한다.
  2. `-march=rv32imf -mabi=ilp32` 전환 시 `Virtual MCU` 코어(`Rv32imCore`)가 `f0`~`f31`, `fflags`/`frm`/`fcsr`, `mstatus.FS` 및 `RV32F` 26종 단정밀도 명령어를 1사이클 결정론적 모델로 실행하고, `RV32D` 명령어는 `illegal_instruction` 트랩으로 유지해 `double` 연산을 기존 Soft-Float 루틴으로 폴백시킨다.
  3. 스타트업 어셈블리(`crt0` / `crt0_verify`)는 `#ifdef __riscv_flen` 조건부 분기를 통해 `RV32IMF` 빌드 시에만 `mstatus.FS` 활성화 및 선점형 `_irq_trap_entry` 내 caller-saved 실수 레지스터(`ft0`~`ft11`, `fa0`~`fa7`)와 `fcsr` 스택 저장·복원을 수행한다.

## Consequences

- 단일 `lib/rv32im/ilp32/libclang_rt.builtins.a` 아카이브가 `-march=rv32im`과 `-march=rv32imf` 양쪽 빌드 및 검증 하네스에 공통 링크된다.
- `-march=rv32imf` 빌드에서는 선점형 인터럽트 진입·복귀 시 추가 20개 FP 레지스터와 `fcsr` 백업을 위해 인터럽트 스택 프레임이 64바이트에서 160바이트(16바이트 정렬)로 확장된다.
- 기존 `RV32IM` 전용 코드 및 테스트는 `mstatus.FS = 0` 기본 상태 및 `#ifndef __riscv_flen` 경로를 그대로 타므로 하위 호환성이 유지된다.
