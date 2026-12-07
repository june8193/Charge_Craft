# 03 — Ch 1 후속 스테이지 재사용 유도 · 매뉴얼 동기화 · 23스테이지 골든 회귀

**Spec:** [spec.md](../spec.md)

**What to build:** `1-1 -> 1-2` 전환 시 `#include "bit_utils.h"`를 자동 삽입하지 않으면서도 주석·브리핑·힌트·Reference Manual을 통해 공용 함수 재사용을 자연스럽게 유도하고, `1-2`에서 공용 함수 기반 풀이와 직접 비트 연산/BSRR 풀이 양쪽이 모두 통과하며 전체 23개 스테이지 골든 회귀가 녹색임을 확인합니다.

**Blocked by:** 02-bitmask-stage-1-1-and-verify-harness

**Status:** ready-for-agent

- [ ] `1-1 -> 1-2` 전환 시 `1-1` 데모 `src/main.c`를 `1-2`의 4개 GPIO 함수 스켈레톤으로 교체하되, `#include "bit_utils.h"`는 자동 삽입하지 않고 코드 주석으로 직접 포함을 안내한다.
- [ ] `1-2` 및 후속 Ch 1 스테이지의 브리핑·힌트에서 `bit_utils.h` 공용 함수(`reg_set_bit`, `reg_clear_bit`, `reg_write_bit`, `reg_read_bit`) 활용을 권장하되, 직접 비트 연산(`|=`, `&= ~`)이나 `BSRR`로 구현해도 검증이 통과되도록 유지한다.
- [ ] Reference Manual(`c-bitwise`, `mcu-gpio`, `Concepts & Help`)을 새 `1-1` 스테이지 및 `bit_utils.h` 공용 함수 패턴과 일관되게 동기화한다.
- [ ] `1-2`에서 `bit_utils.h`를 직접 `#include`해 구현한 풀이과 원시 비트 연산으로 구현한 풀이 양쪽이 모두 Verify를 통과함을 테스트로 검증한다.
- [ ] `0-1`과 신규 `1-1`을 포함한 전체 23개 스테이지 골든 회귀 테스트 및 전체 테스트/타입체크 스위트가 통과한다.
