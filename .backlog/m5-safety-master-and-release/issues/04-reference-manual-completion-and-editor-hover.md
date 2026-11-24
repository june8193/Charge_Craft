# 04 — Reference Manual 전 섹션 완결 및 에디터 심볼 호버·점프 연동

**Spec:** [spec.md](../spec.md)

**What to build:** `Reference Manual` 3대 탭에 Ch 4~5(`EXTI`, `WDT`, `SYS->RST_SR`, 과전류/NTC `ADC0` 채널, 컨택터 `~20 ms` 지연/`100 ms` 데드라인, 2단계 `Fault Latch`) 섹션·비트필드·딥링크를 완결하고, 코드 에디터에서 MMIO 레지스터 및 규격 심볼 호버·클릭 시 해당 `Reference Manual` 섹션으로 즉시 점프하는 UI 연동을 구현한다.

**Blocked by:** 01-safety-peripherals-and-quasi-physical-contactor

**Status:** ready-for-agent

- [ ] `Reference Manual`의 Virtual MCU Datasheet, IEC 61851-1 & Testbed Spec, C & Build Guide 탭에 Ch 4~5 모든 섹션과 32비트 비트필드 명세를 채워 잠금 슬롯(`🔒`)이 스테이지 진행에 따라 100% 해금되도록 완결한다
- [ ] 모든 Ch 4~5 빌드/검증 진단 카드가 해당하는 신규 `Reference Manual` 섹션 ID로 정확히 딥링크된다
- [ ] 코드 에디터에서 MMIO 레지스터(`GPIO->BSRR`, `TIM0->CR`, `EXTI->SR`, `WDT->KR`, `SYS->RST_SR` 등)나 규격 심볼 호버 시 툴팁 미리보기와 함께 클릭 한 번으로 플로팅 `Datasheet` 창의 해당 섹션으로 점프한다
