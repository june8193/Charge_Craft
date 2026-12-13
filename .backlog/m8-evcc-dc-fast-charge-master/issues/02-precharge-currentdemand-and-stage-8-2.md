# 02 — PreCharge(±20V → BMS 릴레이 투입) · CurrentDemand & 8-2 개통

**Spec:** [spec.md](../spec.md)

**What to build:** 가상 SECC `PreCharge` 전압 램프 모델과 `CurrentDemand` 실시간 목표 추종 루프를 구현하고, `8-2(PreCharge 전압 매칭 ±20V 후 BMS 릴레이 투입 & CurrentDemand 실시간 브릿지)` 커리큘럼·`Reference Manual`·검증 시나리오·골든 시드를 완결한다.

**Blocked by:** `01-dc-hv-bus-model-cablecheck-and-stage-8-1`

**Status:** ready-for-agent

- [ ] 가상 SECC `PreCharge` 전압 램프 및 `CurrentDemand` 출력 추종 물리 모델을 구현한다
- [ ] `8-2` 커리큘럼·`Reference Manual`(±20V 돌입 아크 방지 규격 및 Mermaid 시퀀스도)·검증 시나리오(`|V_EVSE - V_Bat| ≤ 20V` 도달 전 `DcRelayReq=CLOSE` 조기 투입 시 즉시 `FAIL`, 매칭 후 `PowerDelivery(Start)` 및 `BMS_Status ↔ CurrentDemand` 실시간 브릿지, 프리차지 타임아웃 방어)·골든 시드를 완결한다
