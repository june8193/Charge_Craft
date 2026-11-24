# 04 — UART0 TX, Build 2단계(mcu.h/계약 헤더) & 스테이지 1-3 시리얼 모니터 해금

**Spec:** [spec.md](../spec.md)

**What to build:** `UART0`(`0x4000_2000`, `SR.TX_READY` ~100-cycle busy/미폴링 드롭) 주변장치와 Build 2단계 읽기 전용 오버레이(`include/mcu.h` 구조체 포인터 + `include/ch1_contract.h`)를 마운트하고, 플레이어가 스테이지 `1-3. 시리얼 모니터 개통`(`uart0_putc`/`uart0_puts`/`uart0_put_dec`)을 통과하면 에디터 하단 `UART0` 시리얼 모니터가 영구 해금되며 오실로스코프에 `UART_TX` 마커가 표시되는 수직 슬라이스.

**Blocked by:** 01-stage-switching-and-stage-1-2-gpio-input

**Status:** ready-for-agent

- [ ] `Virtual MCU`에 `UART0`(`0x4000_2000`, `+0x00 SR`, `+0x04 TXDR`)가 추가되어 `TXDR` 쓰기 후 ~100 cycles 동안 `TX_READY = 0`을 유지하며, `TX_READY == 0` 상태에서 연속 쓰기 시 새 바이트가 드롭되어 `SR` 폴링을 강제한다.
- [ ] `1-3` 진입 시 Build 2단계가 활성화되어 읽기 전용 오버레이에 `include/mcu.h`(주변장치 구조체 포인터 전용, 비트 마스크 미제공) 및 `include/ch1_contract.h`가 마운트되고, `WorkspaceVfs`에서 수정 시도 시 거부된다.
- [ ] `Reference Manual`의 `UART0` 레지스터·비트필드 섹션 및 Build 2단계(`#include`) 가이드 섹션이 `1-3` 진입 시 해금되며, 오실로스코프에 `UART_TX` 전송 이벤트 마커 채널이 활성화된다.
- [ ] 스테이지 `1-3`(`uart0_putc`, `uart0_puts`, `uart0_put_dec`) `Verify`가 문자열·음수 포함 32비트 정수 TX 출력을 검증하고, 통과 시 에디터 하단 드로어의 `UART0 🔒` 시리얼 모니터 탭이 영구 해금되어 `Sandbox Run` 중 실시간 시리얼 로그를 출력한다.
- [ ] Vitest 통합 테스트에서 `UART0` 100-cycle busy 및 미폴링 드롭 동작, `1-3` 골든/오답(`SR` 미폴링, 부호/0 처리 오류) C 펌웨어 판정, 시리얼 모니터 영구 해금 영속성이 검증된다.
