# 03 — 무부하 종료(<5A) · WeldingDetection · 비상 차단 & 8-3 개통

**Spec:** [spec.md](../spec.md)

**What to build:** 가상 HV 버스 전류 감쇠(`<5A`), `WeldingDetection`, `<60V` 잔류 전압 방전 모델을 구현하고, `8-3(무부하 종료 · WeldingDetection & 고전압 비상 차단)` 커리큘럼·`Reference Manual`·검증 시나리오·골든 시드를 완결한다.

**Blocked by:** `02-precharge-currentdemand-and-stage-8-2`

**Status:** ready-for-agent

- [ ] 가상 HV 버스 `<5A` 감쇠, `WeldingDetection`, `<60V` 방전 타임라인 및 `Testbed` DC 컨택터 융착 결함 주입을 구현한다
- [ ] `8-3` 커리큘럼·`Reference Manual`·검증 시나리오(`I<5A` 전 개방 금지, `V_bus≥60V` 조기 인렛 언락 시 즉시 `FAIL`, 충전 중 CAN-FD E2E AC 동결·CRC 오류·CP 상실·인렛 과온도 주입 시 `<50 ms` 비상 차단 및 영구 `Fault Latch`)·골든 시드를 완결한다
