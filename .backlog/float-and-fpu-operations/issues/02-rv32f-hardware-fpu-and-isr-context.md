# 02 — 단정밀도 하드웨어 FPU(`RV32F`) 에뮬레이션 및 스타트업/ISR 문맥 보호

**Spec:** [spec.md](../spec.md)

**What to build:** `Virtual MCU` 에뮬레이터에 32개 단정밀도 부동소수점 레지스터(`f0`~`f31`), `fcsr`, `RV32F` 26종 단정밀도 명령어를 구현하고(배정밀도 `RV32D`는 미구현으로 유지해 `double`이 Soft-Float로 폴백되게 함), `-march=rv32imf` 빌드 시 스타트업 코드가 FPU 활성화 및 선점형 ISR 진입·복귀 시 실수 레지스터 문맥을 자동 백업·복원하도록 하며 관련 아키텍처 결정을 ADR로 기록합니다.

**Blocked by:** `01-soft-float-runtime-and-headers`

**Status:** ready-for-agent

- [ ] `Virtual MCU` 에뮬레이터 코어에 `f0`~`f31` 레지스터, `fflags`/`frm`/`fcsr`(`0x001`~`0x003`) 및 `RV32F` 26종 단정밀도 명령어가 구현되어 사칙연산·제곱근·FMA 4종·비교·분류·부호주입·최소/최대·정수↔실수 변환·메모리 로드/스토어가 IEEE-754 `binary32` 경계값(`±0`, `±Inf`, `NaN`, 오버플로/포화)까지 정확히 동작하고 하드웨어 리셋 시 초기화된다.
- [ ] 배정밀도(`RV32D`) 명령어는 미구현(`illegal_instruction` 트랩)으로 유지되며, `-march=rv32imf -mabi=ilp32`로 컴파일한 C 코드에서 `float`(`0.85f`) 연산은 하드웨어 `RV32F` 명령어로 1사이클 실행되고 `double`(`0.85`) 연산은 티켓 `01`의 Soft-Float 헬퍼(`__muldf3` 등)로 폴백되어 실행 사이클과 `.text` 크기가 현저히 증가함이 E2E 테스트로 입증된다.
- [ ] 정식 및 검증 스타트업 어셈블리(`crt0`)에 `#ifdef __riscv_flen` 조건부 분기가 적용되어, `-march=rv32imf` 빌드에서 선점형 인터럽트(ISR)가 메인 루프의 `float` 연산 도중 끼어들어 별도 `float` 연산을 수행하고 복귀(`mret`)하더라도 메인 루프의 `f` 레지스터와 `fcsr` 문맥이 훼손되지 않음이 통합 테스트로 검증된다.
- [ ] 베어메탈 `RV32IM` + Soft-Float 기본 지원 및 선택적 `RV32F`(`ilp32` ABI) 확장에 관한 아키텍처 결정이 신규 ADR로 기록되고 기존 ADR과의 관계가 명시된다.
