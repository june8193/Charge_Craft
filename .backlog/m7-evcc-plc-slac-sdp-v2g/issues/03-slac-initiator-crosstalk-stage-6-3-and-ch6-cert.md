# 03 — ISO 15118-3 SLAC Initiator, 크로스톡 방어, 6-3 & ch6-cert 개통

**Spec:** [spec.md](../spec.md)

**What to build:** 가상 SECC에 ISO 15118-3 SLAC 응답기(`CM_SLAC_PARM.CNF 0x6065`, `CM_ATTEN_CHAR.IND 0x606E`, `CM_SLAC_MATCH.CNF 0x607D`) 및 다중 충전소 크로스톡·타임아웃·플러그 재연결 결함 주입을 구현하고, `6-3(SLAC Initiator)` 및 `ch6-cert(다중 충전소 크로스톡 SLAC 인증)` 커리큘럼·매뉴얼·검증 시나리오·골든 시드를 완결한다.

**Blocked by:** `02-ethernet-mme-codec-and-stage-6-2`

**Status:** ready-for-agent

- [ ] 가상 SECC SLAC 응답기와 `Testbed` 크로스톡(타 `RunID`/고감쇠 옆 충전기) 주입 컨트롤을 구현하고, `CM_SLAC_MATCH.CNF` 완료 시 `PLC0->SR.LINK_UP` 전환을 연동한다
- [ ] `6-3` 및 `ch6-cert` 커리큘럼·`Reference Manual`(SLAC `MMTYPE` 상수, `C_EV_match_MNBC=10`, 타이머, Mermaid 시퀀스도)·검증 시나리오(크로스톡 배제, 타임아웃 재시도, 도중 플러그 분리 후 새 `RunID` 재매칭)·누적 골든 시드를 완결한다
