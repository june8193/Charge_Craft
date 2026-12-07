# 02 — Stage 1-1 비트마스킹 공용 함수 E2E 및 Verify 하네스

**Spec:** [spec.md](../spec.md)

**What to build:** Chapter 1의 새로운 첫 스테이지 `1-1. 비트마스킹 공용 함수`를 추가해 `include/bit_utils.h` 단일 헤더에 4개의 `static inline` 레지스터 비트 유틸리티(`reg_set_bit`, `reg_clear_bit`, `reg_write_bit`, `reg_read_bit`)를 구현하고, `src/main.c`에서 `0-1`의 `STATUS_LED` 점등을 리팩토링해 `Sandbox Run`과 `Verify`(SRAM 경계값 + 실제 GPIO 레지스터 검증)를 E2E로 통과할 수 있게 합니다.

**Blocked by:** 01-ch1-stage-renumber-and-v3-migration

**Status:** ready-for-agent

- [ ] `1-1` 스테이지 정의(브리핑, 체크리스트, 3단계 힌트)와 Tech Tree 연결(`0-1 -> 1-1 -> 1-2`)을 추가한다.
- [ ] `1-1` 스타터로 `include/bit_utils.h`(헤더 가드, `<stdint.h>`/`<stdbool.h>`, `reg_set_bit`/`reg_clear_bit`/`reg_write_bit`/`reg_read_bit` `static inline` 스텁)와 `src/main.c`(`bit_utils.h`를 `#include`해 `STATUS_LED`를 켜는 리팩토링 데모)를 제공한다.
- [ ] `0-1 -> 1-1` 전환 시 `include/bit_utils.h`가 워크스페이스에 주입되고 `0-1` 튜토리얼 `src/main.c`가 `1-1` 스타터 `src/main.c`로 교체되며, `Sandbox Run`에서 Testbed 녹색 `STATUS_LED`가 점등됨을 확인한다.
- [ ] Verify 하네스 컴파일 시 플레이어 `includeDirs`(`-I include`)를 전달하도록 툴체인 컴파일 계약을 확장한다.
- [ ] `1-1` Verification Harness가 SRAM 변수(bit 0~31 경계값, 인접 비트 보존, set/clear/write(true/false)/read)와 실제 GPIO MMIO 레지스터(`DIR`, `OUT`, `IN`) 양쪽을 검증하며, 올바른 구현은 통과하고 인접 비트를 덮어쓰거나 경계값이 깨진 오답 구현은 실패함을 TDD로 검증한다.
