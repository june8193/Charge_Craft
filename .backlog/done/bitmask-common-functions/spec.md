# Spec: 비트마스킹 공용 함수 스테이지(1-1) 및 Ch 1 재정렬

## Problem Statement (문제 정의)

Stage `0-1`에서 Virtual MCU의 GPIO 레지스터에 비트 OR(`|=`) 연산을 처음 적용해 LED를 켠 플레이어는, 곧바로 이어지는 기존 Chapter 1 첫 스테이지(`1-1. 비트와 LED`)에서 여러 핀을 켜고 끄는 기능을 구현하게 됩니다. 이 과정에서 다음과 같은 학습·설계 공백이 발생합니다.

1. **비트마스킹 개념의 체계적 학습 단계 부재**: 특정 비트만 1로 세트하거나 0으로 클리어하고, 조건부로 값을 쓰거나(`bool`), 특정 비트를 읽는 연산을 독립적으로 연습할 기회 없이 곧바로 다중 핀 제어로 넘어갑니다.
2. **공용 함수 분리 습관 유도 부재**: 실무 임베디드 C 개발에서는 비트 연산, 타이머 유틸리티 등 반복 사용되는 공용 함수를 별도 헤더/모듈로 분리해 재사용하지만, 현재 Chapter 1 흐름은 매 함수마다 원시 비트 연산(`|=`, `&= ~`)을 중복 작성하게 됩니다.
3. **Ch 2 분할 컴파일 이전의 단일 `.c` 구조 유지 필요**: Chapter 2에서 다중 `.c` 파일 분할 컴파일과 링킹을 본격적으로 다루기 전까지는 단일 `.c` 번역 단위(`src/main.c`)를 유지하면서도 실무적인 헤더 분리 경험을 제공해야 합니다.

## Solution (해결 방안)

1. **Chapter 1 앞단에 `1-1. 비트마스킹 공용 함수` 신설 및 Ch 1 번호 재정렬**:
   - `0-1. 첫 LED 켜기` 입문 튜토리얼은 그대로 유지하고, Chapter 1의 첫 스테이지로 `1-1. 비트마스킹 공용 함수`를 추가합니다.
   - 기존 Chapter 1 스테이지들은 한 칸씩 순서를 이동합니다(`1-2` 비트와 LED, `1-3` 접점 읽기, `1-4` 시리얼 모니터 개통, `1-5` 아날로그 세계, `ch1-cert` 보드 자가진단(POST)).
2. **단일 헤더(`include/bit_utils.h`) 기반 `static inline` 공용 함수 구현**:
   - Ch 2 이전까지 `.c` 소스는 `src/main.c` 하나만 유지하면서, `include/bit_utils.h` 단일 헤더에 헤더 가드와 4개의 `static inline` 레지스터 비트 조작 함수를 작성하도록 구성합니다.
   - `1-1`의 `src/main.c`는 `0-1`에서 작성한 `STATUS_LED` 점등을 `bit_utils.h` 호출로 리팩토링한 예시를 제공하여, Testbed에서 `Sandbox Run`으로 녹색 LED 점등을 즉시 확인할 수 있게 합니다.
   - Verification Scenario는 SRAM 변수(bit 0~31 경계값 및 인접 비트 무훼손)와 실제 GPIO MMIO 레지스터 양쪽에서 4개 함수의 동작을 검증합니다.
3. **후속 스테이지(`1-2`+)의 자발적 재사용 유도**:
   - `1-2` 스타터 `src/main.c`에는 `#include "bit_utils.h"`를 자동으로 삽입하지 않고, 주석·미션 브리핑·힌트·Reference Manual을 통해 플레이어가 직접 `#include`해 공용 함수를 재사용하도록 유도합니다.
   - 다만 공용 함수를 사용하지 않고 직접 비트 연산이나 `BSRR` 레지스터로 구현하더라도 검증 통과를 허용해 풀이의 자유도를 보장합니다.
4. **세이브 데이터(`workspace.json`) `schemaVersion: 2 -> 3` 자동 마이그레이션**:
   - 기존 플레이어의 로컬 저장 데이터를 읽을 때 Chapter 1 진행도, 마일스톤 스냅샷, 활성 스테이지 ID를 새 번호 체계로 자동 이관합니다.

## User Stories (사용자 스토리)

1. As a 플레이어, I want `0-1`을 클리어한 뒤 Chapter 1의 첫 스테이지(`1-1`)에서 레지스터의 특정 비트만 안전하게 읽고 쓰는 공용 함수를 직접 구현하고 싶다, so that 이후 스테이지에서 반복되는 비트마스킹 로직을 깔끔하게 재사용할 수 있다.
2. As a 플레이어, I want Ch 2 분할 컴파일을 배우기 전까지는 `.c` 파일이 `src/main.c` 하나만 유지된 상태에서 `include/bit_utils.h` 단일 헤더에 공용 함수를 작성하고 싶다, so that 빌드/링킹 복잡도 없이 헤더 분리와 `static inline` 공용화 패턴을 자연스럽게 익힐 수 있다.
3. As a 플레이어, I want `1-1`에서 내가 구현한 공용 함수로 `0-1`의 `STATUS_LED` 점등을 리팩토링해 `Sandbox Run`으로 LED가 켜지는 것을 확인하고 싶다, so that 공용 함수가 실제 Virtual MCU 하드웨어 제어에 어떻게 쓰이는지 체감할 수 있다.
4. As a 플레이어, I want `1-1`의 `Verify` 실행 시 0번부터 31번 비트까지의 경계값과 인접 비트 보존, 그리고 실제 GPIO 레지스터 제어가 모두 검증되기를 원한다, so that 내가 만든 공용 함수가 이후 스테이지에서도 안전하게 동작함을 확신할 수 있다.
5. As a 플레이어, I want `1-2` 이후 스테이지에서 `#include "bit_utils.h"`가 강제되거나 자동 삽입되지 않고, 내가 직접 `#include`해 공용 함수를 쓰도록 안내받되 원시 비트 연산이나 `BSRR`로 풀어도 통과되길 원한다, so that 실무적인 선택과 학습 자율성을 모두 유지할 수 있다.
6. As a 기존 플레이어, I want 앱 업데이트 후 기존 `workspace.json` 세이브 데이터를 불러올 때 내 Chapter 1 진행도와 스냅샷이 새 스테이지 번호(`1-2 ~ 1-5`, `ch1-cert`)로 자동 이관되길 원한다, so that 기존 진행 내역이 유실되거나 꼬이지 않는다.

## Implementation Decisions (구현 결정사항)

1. **Chapter 1 스테이지 번호 체계 및 해금 순서**:
   - `0-1` (튜토리얼) → `1-1` (비트마스킹 공용 함수) → `1-2` (비트와 LED) → `1-3` (접점 읽기) → `1-4` (시리얼 모니터 개통) → `1-5` (아날로그 세계) → `ch1-cert` (보드 자가진단 POST).
   - 기존 런타임 호환 별칭이었던 `'1-5' -> 'ch1-cert'` 정규화 매핑은 `1-5`가 실제 스테이지 ID로 사용되므로 제거하고, 레거시 `1-5` 진행도 처리는 세이브 마이그레이션(`schemaVersion: 2 -> 3`) 계층에서만 수행합니다.
   - 스테이지 진행 랭크, Build Stage 2(UART/시스템 오버레이) 전환 시점(`1-4` 이상), ADC0 아날로그 스테이지 판정(`1-5` 이상), Tech Tree 노드 슬롯·의존성, UI 내 시리얼/UART 해금 조건을 모두 새 번호 체계에 맞게 정렬합니다.

2. **단일 헤더(`include/bit_utils.h`) C API 계약**:
   - `include/bit_utils.h`는 헤더 가드(`#ifndef BIT_UTILS_H` / `#define BIT_UTILS_H` / `#endif`)와 `<stdint.h>`, `<stdbool.h>` 포함을 스타터로 제공하며, 플레이어는 아래 4개 `static inline` 함수 본문을 구현합니다.
   ```c
   static inline void reg_set_bit(volatile uint32_t *reg, uint8_t bit);
   static inline void reg_clear_bit(volatile uint32_t *reg, uint8_t bit);
   static inline void reg_write_bit(volatile uint32_t *reg, uint8_t bit, bool value);
   static inline bool reg_read_bit(const volatile uint32_t *reg, uint8_t bit);
   ```
   - `reg_read_bit`의 첫 번째 매개변수는 `const volatile uint32_t *`로 정의하여 읽기 전용 레지스터(`GPIO->IN`, `UART0->SR`)와 일반 RW 레지스터 포인터 모두 경고 없이 전달할 수 있어야 합니다.
   - `bit` 인자 범위(`0..31`) 처리 시 `1u << bit` 형태로 부호 없는 32비트 시프트를 사용하여 bit 31에서의 UB(Undefined Behavior)를 방지하도록 안내합니다.

3. **Verify 하네스 컴파일 include 경로 확장**:
   - 현재 검증 하네스 컴파일 단계가 시스템 include 경로만 전달하는 경우, 플레이어 워크스페이스의 `includeDirs`(`-I include`)도 함께 전달하도록 빌드/툴체인 계약을 확장합니다.
   - 이를 통해 `1-1` Verify 하네스가 `#include "bit_utils.h"`를 포함하여 플레이어의 `static inline` 함수를 SRAM 변수(bit 0~31 경계값, 인접 비트 보존, set/clear/write/read 조합)와 실제 GPIO MMIO 레지스터 양쪽에서 직접 호출·검증할 수 있습니다.

4. **스타터 파일 주입 및 튜토리얼 전환 불변식**:
   - `0-1 -> 1-1` 진입 시: `include/bit_utils.h`를 워크스페이스에 추가하고, `0-1` 튜토리얼 `src/main.c`는 `bit_utils.h`의 `reg_set_bit` 호출로 `STATUS_LED`를 켜는 `1-1` 데모 `src/main.c`로 교체합니다.
   - `1-1 -> 1-2` 진입 시: 기존 `1-1` 데모 `src/main.c`가 아직 `1-2`의 4개 GPIO 함수 스켈레톤으로 전환되지 않은 상태라면 `1-2` 스타터 `src/main.c`로 교체합니다. 이때 `#include "bit_utils.h"`는 자동으로 삽입하지 않고 주석으로 안내합니다.
   - `1-2` 및 후속 스테이지의 브리핑·힌트·Reference Manual(`c-bitwise`, `mcu-gpio`, `Concepts & Help`)에서는 `bit_utils.h` 재사용을 권장하되, Verification Scenario는 공용 함수 사용 여부를 정적 검사로 강제하지 않고 동작 계약만 검증합니다.

5. **`workspace.json` `schemaVersion: 2 -> 3` 마이그레이션 계약**:
   - 기존 `schemaVersion: 1 -> 2` 업캐스트 이후 `2 -> 3` 업캐스트를 순차 적용합니다.
   - 마이그레이션 시 아래 매핑에 따라 `stageProgress` 키, `milestoneSnapshots` 키, `workbenchLayout.activeStageId`를 변환합니다(이미 `3` 이상인 스키마는 재변환하지 않음).
   ```text
   1-1  ->  1-2
   1-2  ->  1-3
   1-3  ->  1-4
   1-4  ->  1-5
   1-5  ->  ch1-cert
   ```
   - 마이그레이션된 세이브에서 `1-2` 이상이 이미 진행/클리어 상태더라도 새로 추가된 `1-1` 스테이지가 잠기거나 접근 불가 상태가 되지 않고 플레이 가능 상태를 유지해야 합니다.

## Testing Decisions (테스트 결정사항)

- **검증 기준**: 내부 구현 세부가 아니라 실제 크로스 컴파일, Virtual MCU 시뮬레이션 결과, 세이브 마이그레이션 및 워크벤치 UI 전환 등 외부 관찰 동작을 TDD(Red-Green-Refactor) 및 격리된 인메모리/임시 디렉터리 환경에서 검증합니다.
- **사전 합의된 핵심 테스트 심 (Pre-agreed Seams)**:
  1. **`BuildEngine` + `VerificationRunner` + `Rv32imCore` E2E 검증 파이프라인 심**:
     - *Catches*: 실제 Clang/LLD 크로스 컴파일(`-Iinclude` 포함), `include/bit_utils.h` 4개 `static inline` 함수의 bit 0~31 경계값·인접 비트 보존·GPIO 레지스터 반영, `1-2` 이후 `bit_utils.h` 활용 풀이 및 직접 비트 연산/BSRR 풀이 양쪽 호환, 전체 23개 스테이지 골든 회귀.
     - *Misses*: Electron IPC 직렬화 및 렌더러 UI 클릭/렌더링 인터랙션.
  2. **`WorkspacePersistence` + `CurriculumRegistry` + `TechTreeLayout` 상태·마이그레이션 심**:
     - *Catches*: `workspace.json` `schemaVersion: 2 -> 3` 업캐스트 시 Ch 1 `stageProgress`·`milestoneSnapshots`·`activeStageId` 시프트 및 신규 `1-1` 접근성, `0-1 -> 1-1 -> 1-2` 해금 순서와 테크 트리 배치 충돌, `BuildStage2`·`ADC0` 해금 랭크 정합성.
     - *Misses*: 실제 디스크 원자적 쓰기 실패 및 Electron 창 픽셀 레이아웃.
  3. **`WorkbenchShell` 통합 UI 심**:
     - *Catches*: `0-1 -> 1-1`, `1-1 -> 1-2` 전환 시 스타터 파일 주입(`include/bit_utils.h` 생성, 튜토리얼 `main.c` 교체, `1-2`에 `#include "bit_utils.h"` 미자동삽입), 브리핑·힌트·Reference Manual 표시 및 UART 해금 UI 분기.
     - *Misses*: 실제 Chromium 폰트 메트릭·스크롤 물리 동작 및 네이티브 LLVM 실행 시간.
- **참고할 기존 테스트 패턴 (Prior Art)**:
  - 기존 전체 스테이지 골든 회귀 테스트(`All22StagesGoldenRegression`), 검증 빌드·러너 통합 테스트(`VerificationBuild`, `VerificationRunner`), 워크스페이스 영속성·커리큘럼 레지스트리·테크 트리 레이아웃 단위 테스트, 워크벤치 셸 통합 테스트(`WorkbenchShell`).

## Out of Scope (범위 제외 사항)

- 타이머·딜레이 등 기타 실무 공용 유틸리티(`time_utils.h` 등) 스테이지 추가 (별도 후속 작업으로 분리)
- `1-2` 이후 스테이지에서 `bit_utils.h` 함수 사용 여부에 대한 정적 AST/소스 강제 검사
- Chapter 1에서의 다중 `.c` 파일 분할 컴파일 도입 (Chapter 2 영역 유지)
- 다중 비트 필드 조작 함수(`reg_write_field` 등)의 `1-1` 필수 요구사항 포함

## Further Notes (기타 참고사항)

- 프로젝트 에이전트 규칙(`GEMINI.md`)의 TDD(Red-Green-Refactor) 및 테스트 격리 원칙을 준수합니다.
- `GLOSSARY.md`의 도메인 용어(`Virtual MCU`, `Testbed`, `Verification Scenario`, `Reference Manual` 등)를 브리핑, 매뉴얼, 테스트 설명 전반에 일관되게 사용합니다.
