# 01 — EXTI · WDT · 20ms 컨택터 지연 · 과전류/NTC 센서 및 Testbed 결함 주입

**Spec:** [spec.md](../spec.md)

**What to build:** Virtual MCU에 `EXTI`(RCD 트립 `ISR_EXTI` 고우선순위 선점), `WDT`(`KR` 킥·타임아웃 리셋·`GPIO` 0 페일세이프·`SYS->RST_SR` 리셋 원인 판별), 과전류·NTC 과온도 `ADC0` 채널, 컨택터 `~20 ms` 기계식 개폐 지연 및 `Aux` 릴레이 융착 결함 모델을 추가하고, `mcu.h`/`crt0` 및 샌드박스 `Testbed` UI 결함 주입 컨트롤까지 E2E 개통한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] `EXTI` MMIO 블록(`CR`, `SR` W1C, `IER`), `IRQ_NUM_EXTI` 슬롯 및 `crt0` 약한 심볼 `ISR_EXTI`를 추가해 RCD 트립 시 고우선순위로 메인 루프·저우선순위 ISR을 즉시 선점한다
- [ ] `WDT` MMIO 블록(`KR`, `PR`, `RLR`, `SR`)을 추가해 주기적 킥 시 리셋을 방지하고, 타임아웃 시 하드웨어 리셋과 동시에 `GPIO` 출력을 `0`으로 복귀시키며 `SYS->RST_SR`의 워치독 리셋 비트를 세트한다(전원 리셋과 구분, W1C 클리어)
- [ ] `ADC0`에 정류 실효 전류(`ADC0_CH_CURRENT`) 및 NTC 온도(`ADC0_CH_TEMP`) 채널을 추가하고 정수 선형 스케일로 변환한다
- [ ] `GPIO` 컨택터 코일 제어 후 실제 주 접점 및 `Aux` 접점 반영에 결정론적 `~20 ms`(`200_000 cycles`) 지연을 적용하며, `Aux` 융착 결함 주입 시 코일 `OFF` 후에도 `Aux`가 닫힘 상태로 고착된다
- [ ] 읽기 전용 `mcu.h`에 `EXTI`, `WDT` 구조체·베이스 매크로를 노출하고 `Testbed` UI에 RCD 트립, 릴레이 융착, 과전류, 과온도 주입 컨트롤을 추가해 시뮬레이션 동작을 검증한다
