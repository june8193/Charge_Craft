# 02 — TIM0 입력 캡처·차량 인렛 모델 및 Ch 3 EVCC(3-1~ch3-cert) 개통

**Spec:** [spec.md](../spec.md)

**What to build:** Virtual MCU `TIM0`에 CP 1 kHz PWM 입력 캡처(`IC_PERIOD`, `IC_HIGH`, `IC_SR`)와 차량 인렛 준물리 모델(`S2_SWITCH` State B↔C, `PP/PD` 분압, `INLET_LOCK_CMD`/`FB` 기계식 잠금 지연 및 구속 결함)을 추가하고, `Ch 3`(`3-1`~`3-3`, `⭐ B2`, `ch3-cert`) 커리큘럼·`Reference Manual`·`Concepts & Help`·물리 핀 검증 시나리오·골든 펌웨어 시드 및 `Testbed` 인렛/S2 컨트롤까지 E2E로 개통한다.

**Blocked by:** `01-evcc-domain-docs-and-v5-migration`

**Status:** ready-for-agent

- [ ] `TIM0` 주변장치에 `+0x1C IC_PERIOD`, `+0x20 IC_HIGH`, `+0x24 IC_SR`(W1C) 입력 캡처 레지스터를 구현하고 `<mcu.h>` 읽기 전용 오버레이에 노출한다
- [ ] 차량 인렛 준물리 모델(`S2_SWITCH`에 따른 CP State B↔C 전환, `PP/PD` 커넥터 감지, `INLET_LOCK_CMD` 구동 후 기계식 지연 및 구속 결함 시 `INLET_LOCK_FB = 0` 고착)을 결정론적 Lockstep 시뮬레이터에 구현한다
- [ ] `3-1`(+ `⭐ B2`), `3-2`(CP 듀티 측정 `16%/25%/53.3%`, `5%` HLC 식별, `200 µs` 글리치 디바운싱 & `S2` 제어), `3-3`(`PP/PD` & 인렛 잠금/구속 타임아웃), `ch3-cert` 커리큘럼·`Reference Manual`·3단계 힌트·물리 핀 검증 시나리오·골든 시드를 작성한다
- [ ] `Testbed` UI에 차량 인렛 잠금 상태, `S2` 스위치 상태, `PP/PD` 프리셋 및 인렛 구속 결함 주입 컨트롤을 추가하고 관련 시뮬레이션·렌더러 테스트를 모두 통과한다
