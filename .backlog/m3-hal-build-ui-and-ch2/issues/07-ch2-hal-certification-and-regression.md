# 07 — Ch 2 Certification(2-5 HAL 팩 완성) 및 Ch 2 비차단 회귀 배지

**Spec:** [spec.md](../spec.md)

**What to build:** Ch 2 최종 관문 `2-5. Ch 2 Certification — 나만의 HAL 팩 완성`(`ch2-cert`)을 개통하여 읽기 전용 `include/ch2_contract.h` 기반의 누적 Ch 2 HAL 시나리오 전체(`2-1`~`2-5`, 보너스 `B1` 제외)를 단일 다중 파일 코드베이스로 검증하고, Ch 2 비차단 회귀 배지 및 Ch 3 진입 잠금 해제를 완성하는 수직 슬라이스.

**Blocked by:** 06-tim0-trgo-adc0-settling-and-stage-2-4

**Status:** ready-for-agent

- [ ] 읽기 전용 시스템 오버레이에 `include/ch2_contract.h`가 마운트되고, `2-5`(`ch2-cert`) `Verify` 시 플레이어의 다중 파일 HAL 코드베이스가 `TIM0` `1 kHz` PWM 제어(`2-3`), `TIM0 TRGO ↔ ADC0` + `ISR_ADC0` 양/음 피크 정밀 측정(`2-4`), 및 Ch 2 HAL 계약 전체를 누적 시나리오로 동시 검증한다.
- [ ] 선택 보너스 `B1`은 `ch2-cert` 필수 검증 및 누적 회귀 대상에서 제외된다.
- [ ] Ch 2 스테이지(`2-3`, `2-4` 등)에서 `Verify` 실행 시 이미 클리어한 Ch 2 선행 스테이지에 대한 비차단 회귀 점검을 수행하고 `TechTree` 및 상단 HUD 회귀 배지를 갱신한다.
- [ ] `ch2-cert` 통과 시 `Ch 2 Certification` 완료 상태가 `WorkspacePersistence`에 영속 저장되고 Ch 3(`3-1`) 해금 조건을 충족한다.
- [ ] Vitest 통합 테스트에서 다중 파일 HAL 골든 펌웨어의 `ch2-cert` 통과, 부분 계약 누락 오답 실패, `B1` 미클리어 상태에서의 `ch2-cert` 통과, 및 Ch 2 비차단 회귀 배지 갱신이 검증된다.
