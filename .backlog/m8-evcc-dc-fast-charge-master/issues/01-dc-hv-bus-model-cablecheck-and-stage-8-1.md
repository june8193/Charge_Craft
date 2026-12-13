# 01 — DC 고전압 버스 모델 · CableCheck & 8-1 개통

**Spec:** [spec.md](../spec.md)

**What to build:** 가상 SECC DC 고전압 출력부(500V 절연 시험 및 절연 파괴 결함)와 `<v2g_exi.h>` DC 메시지(`CableCheck` 등) 코덱, `Testbed` DC HV 버스 게이지·절연 불량 주입기를 구현하고, `8-1(인렛 잠금 & CableCheck — BMS 릴레이 OPEN 유지)` 커리큘럼·`Reference Manual`·검증 시나리오·골든 시드를 E2E로 개통한다.

**Blocked by:** None — can start immediately *(M7 완료 전제)*

**Status:** ready-for-agent

- [ ] `<v2g_exi.h>`에 DC 전력 단계(`CableCheck`, `PreCharge`, `PowerDelivery`, `CurrentDemand`, `WeldingDetection`, `SessionStop`) EXI 코덱을 추가하고, 가상 SECC 500V `CableCheck` 및 절연 불량(`FAILED`) 응답 모델을 구현한다
- [ ] `Testbed` UI에 DC HV 버스 전압/전류 표시 및 절연 파괴 결함 주입 컨트롤을 추가한다
- [ ] `8-1` 커리큘럼·`Reference Manual`·검증 시나리오(`INLET_LOCK_FB==1` & `BMS DcRelayState==OPEN` 확인 후 `S2 ON`, `Ongoing→Finished` 전이, 릴레이 닫힘/절연 파괴 시 차단)·골든 시드를 완결한다
