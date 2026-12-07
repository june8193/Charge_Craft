# 01 — Soft-Float 런타임 링크 및 `<float.h>` / 경량 `<math.h>` 개통

**Spec:** [spec.md](../spec.md)

**What to build:** LLVM 사이드카와 앱 패키징 리소스에 순수 32비트 `RV32IM`(`ilp32` ABI) Soft-Float 빌트인 런타임을 포함해 모든 빌드 및 검증 파이프라인 링크 단계에 자동 연결하고, Freestanding `<float.h>`와 경량 `<math.h>`를 시스템 헤더 오버레이로 제공하여 전 스테이지에서 런타임 `float`·`double` 연산이 미정의 심볼 없이 컴파일·링크·실행되도록 합니다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] LLVM 사이드카 셋업 및 앱 패키징 리소스 필터에 압축 명령어(`RV32C`)가 없는 순수 32비트 `RV32IM`(`ilp32` ABI) Soft-Float 빌트인 런타임 아카이브가 포함되고 리소스 검증 테스트로 보호된다.
- [ ] 정식 빌드, `Makefile` 빌드, 검증 하네스 빌드 전 경로의 링크 단계에 Soft-Float 빌트인 런타임이 자동 연결되어 런타임 `float` 및 `double` 사칙연산·비교·단/배정밀도 변환·정수↔실수(32/64비트) 형변환이 미정의 심볼 없이 링크되고 `Virtual MCU`에서 정확한 IEEE-754 결과를 산출한다(미사용 시 불필요한 심볼이 과도하게 포함되지 않거나 기존 스테이지 메모리 예산을 침범하지 않음).
- [ ] 읽기 전용 시스템 헤더 오버레이에 Freestanding `<float.h>`와 외부 `libm` 미정의 심볼을 유발하지 않는 경량 `<math.h>`(`NAN`, `INFINITY`, `isnan`, `isinf`, `isfinite`, `fabsf`, `fabs`, `fminf`, `fmaxf`, `sqrtf`)가 추가되어 전 스테이지에서 `#include` 및 실행이 가능하다.
- [ ] 기존 전 스테이지 골든 펌웨어 회귀 테스트가 Soft-Float 런타임 연결 상태에서도 회귀 없이 모두 통과한다.
