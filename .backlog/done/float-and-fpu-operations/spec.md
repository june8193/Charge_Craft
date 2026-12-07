# Spec: 실수(float/double) 연산 지원 및 단정밀도 FPU 비교 학습(⭐ B3)

## Problem Statement (문제 정의)

1. 현재 베어메탈 `RV32IM`(`-ffreestanding -nostdlib`) `Build Pipeline`에 Soft-Float 빌트인 런타임이 링크되지 않아, 플레이어가 변수 간 런타임 `float`/`double` 사칙연산·비교·형변환을 작성하면 컴파일은 통과하더라도 링크 단계에서 `__addsf3`, `__mulsf3`, `__divdf3` 등 미정의 심볼 오류가 발생하고 진단 카드가 이를 사용자 함수 오타·구현 누락으로 오안내합니다.
2. 특히 Chapter 3 이후 자율 설계 구간이나 IEC 61851-1 듀티 공식(`0.6`, `2.5`, `53.3%`) 구현 시 실수 연산을 시도하는 자연스러운 풀이가 차단됩니다.
3. 실무 차량·충전기용 MCU 라인업(예: NXP S32K11x Cortex-M0+ No-FPU vs S32K14x Cortex-M4F / S32K31x Cortex-M7 단정밀도 FPU)에서 핵심이 되는 **FPU 유무에 따른 실행 사이클·Flash 용량 한계**와 **단정밀도 FPU 칩에서의 `0.85` vs `0.85f`(`double` 암묵적 승격) 성능 급락 함정**을 직접 비교·학습할 수단이 없습니다.

## Solution (해결 방안)

1. **전 스테이지 Soft-Float 기본 링크 & 실수 표준 헤더 개통**:
   - 압축 명령어(`RV32C`)가 없는 순수 32비트 `RV32IM`(`ilp32` ABI) Soft-Float 빌트인 런타임을 사이드카 및 앱 패키징 리소스에 포함해 자동 링크하고, Freestanding `<float.h>` 및 경량 `<math.h>`를 기본 마운트하여 어느 스테이지에서든 `float`·`double` 연산이 정상 컴파일·링크·실행되도록 합니다.
2. **단정밀도 하드웨어 FPU(`RV32F`) 에뮬레이션 및 스타트업/ISR 문맥 보호**:
   - `Virtual MCU` 에뮬레이터에 32개 단정밀도 레지스터(`f0`~`f31`), `fcsr`(`fflags`/`frm`), `RV32F` 26종 단정밀도 명령어를 구현하고 배정밀도(`RV32D`) 명령어는 의도적으로 제외합니다.
   - 이를 통해 `-march=rv32im`(FPU OFF, S32K11x급: `float`·`double` 모두 Soft-Float)과 `-march=rv32imf`(단정밀도 FPU ON, S32K14x/31x급: `float`는 1사이클 HW FPU, `double`은 Soft-Float 폴백) 두 모드를 동일 `ilp32` ABI 위에서 전환·비교할 수 있게 하며, 스타트업 어셈블리가 `-march=rv32imf` 빌드 시 FPU 활성화 및 선점형 ISR 진입·복귀 시 caller-saved 실수 레지스터(`ft0`~`ft11`, `fa0`~`fa7`, `fcsr`) 스택 대피·복원을 자동 처리합니다.
3. **빌드·디버그·진단 관측성 강화**:
   - 스테이지 `2-2`부터 `Build Pipeline` 오버레이에 `-march=rv32imf`(단정밀도 HW FPU) 및 `-Wdouble-promotion` 토글(Ch 3+ `Makefile` SSOT 구간에서는 활성 플래그 상태 읽기 전용 반영)과 `.o` 심볼 테이블 내 Soft-Float 런타임 헬퍼 심볼 식별 배지를 제공합니다.
   - `-Wdouble-promotion` 한국어 진단 해설 및 `Watch & MMIO` 전역변수 워치의 `float`(4B)/`double`(8B) 값 포맷 보기를 추가합니다.
4. **Chapter 4 선택 보너스 스테이지 `⭐ B3` 및 `Reference Manual` 확장**:
   - `4-2` 클리어 시 해금되는 `⭐ B3`에서 전류/NTC 온도 실시간 센서 필터의 Soft-Float 사이클 예산 초과와 `0.85` vs `0.85f` `double` 승격 2단 함정을 `Makefile` 플래그 연동 정밀 사이클 계측 하네스로 실습하게 합니다.
   - 기존 초반 스테이지(`1-5`, `ADC0`)의 `'float 금지'` 문구를 `'Soft-Float 오버헤드로 인한 정수 권장'`으로 완화하며 S32K 실무 대응 매뉴얼·용어 가이드를 수록합니다.

## User Stories (사용자 스토리)

1. As a 플레이어, I want 전 스테이지에서 `float`/`double` 연산 및 `<float.h>`/경량 `<math.h>` 유틸리티를 작성했을 때 미정의 심볼 링크 에러 없이 빌드·실행되길 원한다, so that 정수 스케일링 외에 실수 기반 수식도 자유롭게 실험하고 구현할 수 있다.
2. As a 플레이어, I want `-march=rv32im`(FPU OFF)과 `-march=rv32imf`(단정밀도 FPU ON)를 전환하며 동일 C 코드의 `.text` Flash 크기와 `SYS->CYCLE_LO` 실행 사이클 격차를 비교하고 싶다, so that FPU 유무가 MCU 성능과 메모리에 미치는 영향을 체감할 수 있다.
3. As a 플레이어, I want 선점형 인터럽트(`TIM0`/`ADC0`/`EXTI` ISR)와 메인 루프가 동시에 `float` 연산을 수행해도 레지스터 값이 손상되지 않길 원한다, so that 인터럽트 환경에서도 부동소수점 연산을 안전하게 사용할 수 있다.
4. As a 플레이어, I want `2-2` 이후 `Build Pipeline`에서 FPU 및 `-Wdouble-promotion` 플래그를 토글(또는 Ch 3+ `Makefile` 상태 확인)하고 `.o` 심볼 테이블에서 `__mulsf3`/`__muldf3` 등 Soft-Float 호출 유무를 배지로 즉시 식별하고 싶다, so that 내 코드가 하드웨어 FPU를 타는지 소프트웨어 폴백으로 빠졌는지 한눈에 파악할 수 있다.
5. As a 플레이어, I want `0.85`처럼 `f` 접미사가 누락된 리터럴로 `float`가 `double`로 암묵적 승격될 때 `-Wdouble-promotion` 한국어 진단 카드로 원인과 해결책(`0.85f`)을 안내받고 싶다, so that 단정밀도 FPU MCU에서의 실무 성능 함정을 빠르게 교정할 수 있다.
6. As a 플레이어, I want 디버거 일시정지 및 스냅샷 커서 상태에서 `Watch & MMIO` 전역변수를 `float`(4B)/`double`(8B) 실수 포맷으로 전환해 보고 싶다, so that 원시 16진수 대신 실제 물리값으로 디버깅할 수 있다.
7. As a 플레이어, I want Chapter 4 `4-2` 클리어 후 해금되는 선택 보너스 `⭐ B3`에서 기존 EVSE 상태 머신 코드를 오염시키지 않고 실시간 센서 필터의 Soft-Float 데드라인 초과 및 `double` 승격 함정을 해결하며 정확한 소요 사이클 피드백을 받고 싶다, so that FPU 최적화와 고정소수점 선택 기준을 실전 미션으로 체득할 수 있다.
8. As a 플레이어, I want `Reference Manual`과 `Concepts & Help`에서 FPU 유무 차이(NXP S32K11x vs S32K14x/31x 대응), 스타트업 FPU 활성화(`CPACR`/`mstatus.FS`) 및 ISR Stacking 비용, 고정소수점 권장 이유, 전력량 누적 정밀도 증발 및 `NaN` 비교 안전 한계를 학습하고 싶다, so that 실무 임베디드 FPU 설계 역량을 기를 수 있다.

## Implementation Decisions (구현 결정사항)

1. **ADR 확장 선언 (`ADR-0001`, `ADR-0007` 보완 및 신규 ADR 기록)**:
   - 기존 베어메탈 `RV32IM` 단독 실행 결정을 확장하여, 기본 타겟은 `RV32IM` + Soft-Float 런타임 링크를 유지하되 선택적 단정밀도 FPU 확장(`RV32IMF`, 배정밀도 `RV32D` 제외)을 동일 `ilp32` ABI 위에서 지원함을 신규 ADR로 문서화합니다.
2. **Soft-Float 빌트인 런타임 불변식 및 패키징 계약**:
   - 링크되는 Soft-Float 빌트인 아카이브(`float`/`double` 사칙연산, 비교, 단·배정밀도 상호 변환, 32/64비트 정수↔실수 변환 포함)는 **16비트 압축 명령어(`RV32C`)를 전혀 포함하지 않는 순수 32비트 `RV32IM` 명령어와 `ilp32` ABI**로만 구성되어야 합니다(`Virtual MCU`의 4바이트 정렬 명령어 페치 및 미구현 압축 명령어 트랩 방지).
   - 단일 `ilp32` 런타임 아카이브가 `-march=rv32im -mabi=ilp32` 빌드와 `-march=rv32imf -mabi=ilp32` 빌드(`double` 연산 폴백용) 및 검증 하네스 링크에 공통으로 연결되며, 개발용 LLVM 사이드카 셋업 스크립트와 데스크톱 배포 패키징 리소스 필터 양쪽에 누락 없이 포함되어야 합니다.
3. **Freestanding `<float.h>` 및 경량 `<math.h>` 계약**:
   - `<float.h>`는 컴파일러 내장 IEEE-754 매크로(`FLT_RADIX`, `FLT_MANT_DIG`, `FLT_DIG`, `FLT_MIN`, `FLT_MAX`, `FLT_EPSILON`, `DBL_*` 등)를 노출합니다.
   - 경량 `<math.h>`는 무거운 외부 `libm` 바이너리 의존성 없이 컴파일러 빌트인 및 `RV32F`/Soft-Float로 동작하는 핵심 상수·매크로·인라인 유틸리티(`NAN`, `INFINITY`, `isnan`, `isinf`, `isfinite`, `fabsf`, `fabs`, `fminf`, `fmaxf`, `sqrtf`)를 제공합니다(`sqrtf`는 `RV32IMF`에서 하드웨어 `fsqrt.s` 또는 IEEE-754 단정밀도 인라인 폴백으로 외부 `libm` 심볼 미정의가 발생하지 않도록 보장).
4. **`Virtual MCU` 단정밀도 FPU(`RV32F`) 및 스타트업/ISR 문맥 보호 계약**:
   - 32개 32비트 부동소수점 레지스터(`f0`~`f31`)와 부동소수점 제어·상태 CSR(`fflags` `0x001`, `frm` `0x002`, `fcsr` `0x003`, `mstatus.FS`)을 추가하고, `RV32F` 표준 26개 명령어(`FLW`, `FSW`, `FMADD.S`, `FMSUB.S`, `FNMSUB.S`, `FNMADD.S`, `FADD.S`, `FSUB.S`, `FMUL.S`, `FDIV.S`, `FSQRT.S`, `FSGNJ.S`, `FSGNJN.S`, `FSGNJX.S`, `FMIN.S`, `FMAX.S`, `FCVT.W.S`, `FCVT.WU.S`, `FMV.X.W`, `FEQ.S`, `FLT.S`, `FLE.S`, `FCLASS.S`, `FCVT.S.W`, `FCVT.S.WU`, `FMV.W.X`)를 IEEE-754 `binary32` 규격(경계값 `NaN` 정규화, `±0`, `±Inf`, 정수 변환 포화 포함)에 맞게 구현합니다.
   - 기존 디버거 `Inst Step (1 cyc)` 결정론적 모델과의 일관성을 위해 각 `RV32F` 명령어는 1사이클로 실행되며, 수십~수백 개의 정수 명령어를 실행하는 Soft-Float 루틴과의 자연스러운 명령어 수 차이로 50~200배의 실제 사이클 격차를 재현합니다.
   - 배정밀도 `RV32D` 명령어는 구현하지 않으며(실행 시 `illegal_instruction` HardFault), 컴파일러는 `-march=rv32imf`까지만 허용하여 64비트 `double` 연산이 항상 Soft-Float 헬퍼(`__adddf3`, `__muldf3` 등) 호출로 생성되도록 합니다.
   - 정식 및 검증 스타트업 어셈블리(`crt0`)는 `#ifdef __riscv_flen` 조건부 분기를 통해 `-march=rv32imf` 컴파일 시에만 FPU 상태 초기화 및 `_irq_trap_entry` 내 20개 caller-saved 실수 레지스터(`ft0`~`ft11`, `fa0`~`fa7`)와 `fcsr`의 스택 저장·복원을 수행합니다.
5. **빌드 구성 · `Makefile` 파서 · 인스펙터 · 워치 · 진단 계약**:
   - `BuildConfiguration`을 확장하여 아키텍처 모드(`useHwFpu: boolean` 또는 동등한 `rv32im` / `rv32imf` 선택 필드, 기본값 `false`)와 `wDoublePromotion: boolean`(기본값 `false`)을 지원하고, 자동 생성 `Makefile` 및 `MakeSubsetRunner` 플래그 추출기가 `-march=rv32im` / `-march=rv32imf` 및 `-Wdouble-promotion`을 양방향으로 일관되게 직렬화·파싱·캐시 무효화합니다(플레이어가 `Makefile`에서 `-march=rv32imf`로 변경하면 기존 `.o` 캐시가 `Rebuilt`로 전환되어야 함).
   - `.o` 심볼 인스펙터는 컴파일러 생성 Soft-Float 런타임 헬퍼 심볼(`__addsf3`, `__subsf3`, `__mulsf3`, `__divsf3`, `__adddf3`, `__subdf3`, `__muldf3`, `__divdf3`, `__extendsfdf2`, `__truncdfsf2`, `__floatsisf`, `__fixsfsi` 등)에 대해 시각적 `Soft-Float` 식별 배지를 표시합니다.
   - 진단 파서는 `-Wdouble-promotion` 경고 메시지를 감지해 단정밀도 FPU에서 `double` 암묵적 승격이 일으키는 Soft-Float 폴백 원인과 `f` 접미사 해결책을 한국어로 안내하고 FPU 매뉴얼 섹션으로 연결합니다.
   - 전역변수 워치 포맷 타입을 확장하되(`type WatchVariableFormat = 'uint' | 'int' | 'hex' | 'float' | 'double'`), 4바이트 스칼라 변수는 `uint -> int -> hex -> float`, 8바이트 스칼라 변수는 `uint -> int -> hex -> double`(그 외 1B/2B 스칼라는 기존 `uint -> int -> hex`) 순으로 순환하며 리틀 엔디안 IEEE-754 값을 사람이 읽기 쉬운 실수 문자열(`NaN`, `Inf`, `-0.0` 구분 포함)로 렌더링합니다(`f0`~`f31` 레지스터 32개 나열 뷰는 추가하지 않음).
6. **Chapter 4 보너스 스테이지 `⭐ B3` 및 커리큘럼/매뉴얼 계약**:
   - `⭐ B3`는 Chapter 4에서 `4-2` 클리어 시 해금되는 선택 보너스 스테이지(`id: 'b3'`)로 배치하며, `ch4-cert`의 `requires` 및 Chapter 4 누적 회귀 검증 목록에서 제외합니다(`B1`, `B2`와 동일 원칙).
   - `B3` 진입 시 기존 플레이어 파일을 덮어쓰지 않고 독립 `Firmware Module`(전류·NTC 온도 실시간 필터 헤더·소스, 초기 코드에 `double` 리터럴 상수 함정이 포함된 상태)을 비파괴 주입합니다.
   - `B3`의 일반 `Sandbox` 빌드는 기존과 동일하게 플레이어 `Makefile` 정식 빌드를 따르되, `B3`의 `Verify` 실행 시에는 플레이어 `Makefile`을 파싱해 문법 유효성, 실험 모듈 빌드 규칙 포함 여부, 추출된 `CFLAGS`(`-march=rv32im` vs `-march=rv32imf`, 최적화 플래그 등)를 검증한 뒤 해당 플래그로 전용 C 검증 하네스(`-e __verify_main`)를 컴파일·링크합니다. 이를 통해 플레이어의 기존 `main.c` EVSE 상태 머신을 수정하지 않고도 ① 필터 수치 정확도(허용 오차 내 수렴)와 ② `SYS->CYCLE_LO` 실시간 사이클 예산 통과 여부를 정밀 수치로 채점합니다(FPU OFF 또는 `double` 승격 잔존 시 사이클 예산 초과로 실패, `-march=rv32imf` + 단정밀도 `float` 리터럴 또는 동등한 고정소수점 최적화 시 예산 내 통과).
   - 기존 `ADC0` 데이터시트와 `1-5` 브리핑의 `'float/double 금지'` 표현은 `'기본 RV32IM(FPU OFF)에서는 Soft-Float 오버헤드(사이클·Flash 증가)가 발생하므로 정수(mV) 스케일링을 권장합니다'`로 완화하고, `Reference Manual` 및 `Concepts & Help`에 FPU 유무 차이(NXP S32K11x vs S32K14x/31x 비교), 스타트업 FPU 활성화(`CPACR`/`mstatus.FS`) 및 ISR Stacking 비용, `double` 승격(`-Wdouble-promotion`), 누적 전력량 정밀도 증발 및 `NaN` 비교 안전 한계를 다루는 문서·용어를 추가합니다. 워크벤치 UI 라벨 변경 사항은 `docs/ui-glossary.md`에 동기화합니다.

## Testing Decisions (테스트 결정사항)

- **검증 기준**: 내부 구현 세부가 아니라 실제 Clang/LLD 크로스 컴파일, `Virtual MCU` 시뮬레이션 결과, 세이브/빌드 상태, 워크벤치 UI 동작 등 외부 관찰 동작을 TDD(Red-Green-Refactor) 및 격리된 인메모리/임시 디렉터리 환경에서 검증합니다.
- **사전 합의된 핵심 테스트 심 (Pre-agreed Seams)**:
  1. **`BuildEngine` + `NativeCompilerToolchain` + `VerificationRunner` + `Rv32imCore` E2E 크로스 컴파일·에뮬레이션 심**:
     - *Catches*: 실제 Clang/LLD Soft-Float 링크 및 패키징 리소스 정합성, `<float.h>`/`<math.h>` 동작, `RV32F` 26개 명령어·`fcsr` 정확도, 선점형 ISR 진입/복귀 시 FP 레지스터 문맥 보존, `-march=rv32im` vs `-march=rv32imf`(`float` vs `double`) 간 `.text` 크기·`SYS->CYCLE_LO` 사이클 격차, `B3` `Makefile` 플래그 연동 하네스 채점 및 전체 스테이지 골든 회귀.
     - *Misses*: Electron IPC 브릿지 직렬화 및 React DOM 클릭/렌더링 인터랙션.
  2. **`MakeSubsetRunner` + `BuildConfig` + `DiagnosticsParser` + `SimulationSession` 코어 빌드·디버그 모델 심**:
     - *Catches*: `-march=rv32imf`·`-Wdouble-promotion` 플래그 직렬화/`Makefile` 추출 및 증분 빌드 캐시 무효화, `.o` 심볼 테이블의 Soft-Float 헬퍼 심볼 식별, `-Wdouble-promotion` 한국어 진단 변환, `.symtab` 전역변수의 `float`(4B)/`double`(8B) 워치 값 포맷팅.
     - *Misses*: 네이티브 컴파일러 프로세스 실행 및 브라우저 화면 레이아웃.
  3. **`CurriculumRegistry` + `TechTreeLayout` + `WorkbenchShell` (`BuildPipelineOverlay` / `DebugWatchPanel`) 통합 UI·커리큘럼 심**:
     - *Catches*: `4-2 -> B3` 선택 보너스 토폴로지(`ch4-cert`·회귀 제외) 및 비파괴 스타터 주입, `2-2` 이후 `Build Pipeline` FPU/`-Wdouble-promotion` 토글 및 Ch 3+ 읽기 전용 표시, `.o` Soft-Float 심볼 배지, `Watch & MMIO` `float`/`double` 포맷 전환, 신규 FPU 매뉴얼/용어 해금 및 완화된 `1-5`/`ADC0` 안내 표시.
     - *Misses*: 실제 Electron 패키징 설치본의 OS별 바이너리 로딩(별도 툴체인 리소스 필터 테스트로 보완).
- **참고할 기존 테스트 패턴 (Prior Art)**:
  - 기존 툴체인/사이드카 리소스 테스트(`CompilerToolchain`), 에뮬레이터/인터럽트/세션 테스트(`IrqCtrlAndInterrupts`, `SimulationSession`), `Makefile` 증분/플래그 테스트(`MakeSubsetRunner`, `BuildStage4Ssot`, `Ch3MakefileAndB2`), 진단/빌드 UI/워치 UI 테스트(`DiagnosticsParser`, `BuildPipelineOverlay`, `DebuggerWorkflow`), 전체 스테이지 골든 회귀 수트(`All22StagesGoldenRegression`).

## Out of Scope (범위 제외 사항)

- 배정밀도 하드웨어 FPU(`RV32D`) 명령어 구현 (`double`은 의도적으로 Soft-Float 폴백 유지)
- `Watch & MMIO` 패널 내 `f0`~`f31` 32개 부동소수점 레지스터 개별 목록 뷰
- 초월함수(`sin`, `cos`, `tan`, `log`, `exp`, `pow` 등) 전체를 포함하는 외부 `libm` 번들링
- 플레이어 C 코드에서 수동 조작을 강제하는 FPU 전원 제어 MMIO 레지스터(`CPACR` 수동 초기화 미션)
- `-mabi=ilp32f` 하드웨어 부동소수점 호출 규약 별도 멀티라이브러리 분리 (단일 `ilp32` ABI 유지)

## Further Notes (기타 참고사항)

- 프로젝트 에이전트 규칙(`GEMINI.md`)의 TDD(Red-Green-Refactor), 테스트 격리, UI 변경 시 `docs/ui-glossary.md` 동시 최신화, Windows Git Worktree 정션 생성 금지 규칙을 준수합니다.
- `GLOSSARY.md`의 도메인 용어(`Virtual MCU`, `Testbed`, `Firmware Module`, `Verification Scenario`, `Chapter Certification`, `Build Pipeline`, `Reference Manual` 등)를 스펙·티켓·매뉴얼 전반에 일관되게 사용합니다.
