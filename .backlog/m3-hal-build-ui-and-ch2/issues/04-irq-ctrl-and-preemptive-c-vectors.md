# 04 — IRQ_CTRL 주변장치, 선점형 인터럽트 디스패치 및 crt0 C 벡터 테이블

**Spec:** [spec.md](../spec.md)

**What to build:** 메모리 맵 인터럽트 컨트롤러 `IRQ_CTRL`(`0x4000_4000`: `IER`, `IPR` W1C, `PRIO0`, `GIE`)과 `Rv32imCore`의 우선순위 기반 선점형 인터럽트 디스패치·복귀 메커니즘, `crt0` 약한 심볼 C 벡터 테이블(`ISR_TIM0`, `ISR_ADC0` 등) 및 `include/mcu.h`의 `__enable_irq()`/`__disable_irq()` 헬퍼, 그리고 MMIO 워치·`Reference Manual` `IRQ_CTRL` 섹션을 구축하는 수직 슬라이스.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] `PeripheralBus`에 `IRQ_CTRL`(`0x4000_4000`: `IER`, `IPR` RW1C, `PRIO0`, `GIE`)이 등록되고 스냅샷·MMIO 비트필드 명세(`MmioBitfields`)가 연결된다.
- [ ] `Rv32imCore`가 매 명령어 경계에서 `GIE == 1` 및 활성·펜딩 IRQ의 우선순위를 평가하여, 현재 실행 우선순위보다 높은 IRQ 발생 시 컨텍스트를 보존하고 `crt0` 벡터 테이블로 선점 점프하며 ISR 완료 후 중단 지점(`PC`·레지스터)으로 정확히 복귀한다(고우선순위 인터럽트 중첩 포함).
- [ ] `crt0` 및 `crt0_verify`가 약한 심볼 C 벡터(`ISR_TIM0`, `ISR_ADC0` 등)를 링크해 미정의 시에도 링크 오류 없이 안전 처리되며, `include/mcu.h`에 `IRQ_CTRL` 포인터와 `__enable_irq()`/`__disable_irq()` 인라인 함수가 제공된다.
- [ ] `Reference Manual`의 `Virtual MCU Datasheet`에 `IRQ_CTRL` 레지스터·비트필드 및 C 벡터 테이블 사용법이 추가되고 디버그 워치 패널의 32비트 MMIO 비트필드 뷰에 `IRQ_CTRL`이 표시된다.
- [ ] Vitest 통합 테스트에서 실제 컴파일된 C 펌웨어로 `__enable_irq()`/`__disable_irq()` 임계 구역, 약한 심볼 `ISR_*` 오버라이드 호출, 우선순위 기반 선점 중첩 및 복귀 정확성이 검증된다.
