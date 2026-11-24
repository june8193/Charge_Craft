# 06 — CP PWM 5µs 에지 정착 과도구간, TIM0 TRGO ↔ ADC0 동기 및 스테이지 2-4

**Spec:** [spec.md](../spec.md)

**What to build:** `Testbed` CP PWM의 라이징/폴링 직후 `~5 µs`(`~50 cycles`) 결정론적 에지 정착 과도구간 모델과 `TIM0 TRGO` 하드웨어 트리거 → `ADC0` 자동 변환·`ISR_ADC0`(`EOC` 인터럽트) 위상 동기 파이프라인을 구현하고, 스테이지 `2-4. 5µs의 함정`을 E2E로 검증하는 수직 슬라이스.

**Blocked by:** 05-tim0-pwm-and-stage-2-3

**Status:** ready-for-agent

- [ ] `Testbed` CP PWM 파형이 에지 전이 직후 `~50 cycles`(`5 µs`) 동안 결정론적 과도 슬루/정착 구간을 거쳐 목표 `+V_pos` 또는 `-12V` 레벨에 도달하며, 이 과도 구간은 오실로스코프에서도 관찰 가능하다.
- [ ] `TIM0->CR.TRGO_MODE`에 따라 안정 구간(예: 양전압 평탄부 중앙 / 음전압 평탄부 중앙)에서 `TRGO` 하드웨어 트리거가 발생하며, `ADC0->CR`(`TRIG_SRC`, `EOCIE`) 설정 시 소프트웨어 `START` 없이 자동 변환(`50 cycles`) 후 `SR.EOC` 및 `IRQ_CTRL` `ADC0` IRQ(`ISR_ADC0`)를 발생시킨다.
- [ ] `Reference Manual`에 `ADC0 TRGO` 하드웨어 트리거 모드, `EOCIE` 비트필드, CP `~5 µs` 정착 시간 특성이 추가되고 `MmioBitfields`가 갱신된다.
- [ ] 스테이지 `2-4` 검증 하네스·스텁 복사·3단계 힌트가 연결되어, 비동기 폴링(과도구간 오독)을 거부하고 `TIM0 TRGO` + `ISR_ADC0` 위상 동기 샘플링으로 `1 kHz` PWM 구동 중 양전압 피크(`+9V`/`+6V`)와 음전압 피크(`-12V`)를 오차 범위 내로 분리 캡처하는지 검증한다.
- [ ] Vitest 통합 테스트에서 `~5 µs` 과도구간 중 비동기 샘플링 오독 재현, `TIM0 TRGO ↔ ADC0` + `ISR_ADC0` 동기 캡처 정확성, `2-4` 골든/오답 C 펌웨어 E2E 검증이 통과한다.
