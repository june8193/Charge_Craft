# 04 — Final EVCC Master Cert(ch8-cert: AC 완속 + DC 급속 통합 인증)

**Spec:** [spec.md](../spec.md)

**What to build:** 단일 `Makefile` SSOT 펌웨어 ELF가 `CP 10~96%` AC 완속 충전(`OBC`)과 `CP 5%` DC 급속 충전(`PLC` + `BMS`) 및 모든 안전·CAN-FD E2E·SLAC/V2G 결함 시나리오를 회귀 없이 동시 통과하는 `ch8-cert(Final EVCC Master Cert)`를 완결한다.

**Blocked by:** `03-welding-detection-emergency-shutdown-and-stage-8-3`

**Status:** ready-for-agent

- [ ] `ch8-cert` 누적 마스터 인증 시나리오(AC 완속 전 주기 + DC 급속 전 주기 + 크로스톡 SLAC + CAN-FD E2E 결함 + `<60V` 언락 인터락 동시 검증)를 구현한다
- [ ] `ch8-cert` 커리큘럼·`Reference Manual` 최종 정리·누적 골든 펌웨어 시드 및 마일스톤 스냅샷 연동을 완결한다
