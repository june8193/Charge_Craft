# 05 — TIM0 1kHz PWM, ISR_TIM0 및 스테이지 2-3(1kHz 심장박동) E2E

**Spec:** [spec.md](../spec.md)

**What to build:** `TIM0`(`0x4000_5000`: `CR`, `PSC`, `ARR`, `CCR`, `SR` W1C, `IER`, `CNT`) 주변장치와 DC↔PWM 전환·`10 MHz` 클럭 기반 `1 kHz` PWM 파형 생성, `IRQ_CTRL`과 연동된 주기 인터럽트(`ISR_TIM0`), 오실로스코프의 `1 kHz` CP PWM 파형 시각화, 그리고 스테이지 `2-3. 1kHz 심장박동` E2E 검증을 구현하는 수직 슬라이스.

**Blocked by:** 03-stage-2-1-2-2-and-bonus-b1, 04-irq-ctrl-and-preemptive-c-vectors

**Status:** ready-for-agent

- [ ] `PeripheralBus`에 `TIM0`(`0x4000_5000`: `CR`, `PSC`, `ARR`, `CCR`, `SR` RW1C, `IER`, `CNT`)이 구현되어 `PSC=9`, `ARR=1000` 설정 시 정확히 `1000 µs`(`1 kHz`) 주기로 `UIF`/`CCIF` 플래그 및 `IRQ_CTRL` `TIM0` IRQ를 발생시킨다.
- [ ] `TIM0->CR`의 `PWM_EN` 및 `CCR` 설정에 따라 `Testbed`의 CP 출력이 고정 DC(`+12V`/`-12V`)와 `1 kHz` 가변 듀티 PWM(`+12V`/`+9V`/`+6V` ↔ `-12V`) 사이에서 결정론적으로 전환되며, `Oscilloscope`가 60Hz 피크 보존 데시메이션으로 `1 kHz` PWM 파형을 왜곡 없이 표시한다.
- [ ] `include/mcu.h`에 `TIM0` 레지스터 구조체 포인터가 추가되고(분주/리로드 상수 매크로는 미제공), `Reference Manual`에 `TIM0` 레지스터·비트필드 및 `1 kHz` 계산 공식 섹션이 추가된다.
- [ ] 스테이지 `2-3`(`tim0_init_pwm_1khz`, `tim0_set_duty_permille` / `ISR_TIM0` 등 규격 계약) 검증 하네스·스텁 복사·3단계 힌트가 연결되어 듀티(`25%`, `50%`, `80%` 등) 정밀도 및 `ISR_TIM0` 주기 호출 횟수를 채점한다.
- [ ] Vitest 통합 테스트에서 `TIM0` 사이클 타이밍·PWM 듀티·`ISR_TIM0` 주기 인터럽트·`2-3` 골든/오답(`PSC` 오류, `SR` W1C 미클리어 무한 재진입 등) E2E 검증이 통과한다.
