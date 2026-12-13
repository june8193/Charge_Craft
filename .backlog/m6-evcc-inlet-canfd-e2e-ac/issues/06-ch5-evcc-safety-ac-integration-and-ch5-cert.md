# 06 — Ch 5 EVCC 안전 보호(5-1, 5-2, ⭐ B3), AC 완속 통합(5-3) & ch5-cert

**Spec:** [spec.md](../spec.md)

**What to build:** VCU 기어 `P` 인터락, 인렛 NTC 과온도(`> 85 °C`), `100 ms` `S2` 비상 개방, `WDT` 리셋 안전 복구, 2단계 `Fault Latch`와 AC 완속 통합(`min(CP 10~96%, PP, BMS)` → CAN-FD E2E `EVCC_OBC_Cmd` 전류 지령 및 인렛 잠금/언락)을 검증하는 `5-1`, `5-2`, `⭐ B3`, `5-3`, `ch5-cert` 커리큘럼·매뉴얼·검증 시나리오·골든 시드를 완결한다.

**Blocked by:** `05-autosar-e2e-profile5-stage-4-3-and-ch4-cert`

**Status:** ready-for-agent

- [ ] `5-1`(인렛 과온도 `> 85 °C`, VCU 기어 `P` 이탈, CP 상실 시 `100 ms` 이내 `S2` 개방 및 `EVCC_OBC_Cmd` `0A` 지령)과 `⭐ B3`(RV32IMF FPU `double` 승격 함정, EVCC 도메인 맥락 정렬) 커리큘럼·검증 시나리오·골든 시드를 완결한다
- [ ] `5-2`(행 주입 시 `WDT` 리셋 후 `SYS->RST_SR WDT_FLAG` 판별 및 1단계 케이블 분리 복구형 vs 2단계 영구 Fault Latch 구분) 커리큘럼·검증 시나리오·골든 시드를 완결한다
- [ ] `5-3`(AC 완속 통합: 플러그 삽입 → 기어 `P` 확인 → 인렛 잠금 → `S2 ON` → `min(CP, PP, BMS)` OBC 전류 추종 및 동적 변경 → 정상 종료 `OBC 0A → S2 OFF → 인렛 언락`) 커리큘럼·검증 시나리오·골든 시드를 완결한다
- [ ] `ch5-cert`(EVCC AC 완속 마스터 인증: Ch 3~5 누적 프로토콜 + CAN-FD E2E 결함 + WDT + 2단계 Fault Latch 동시 통과) 시나리오·골든 시드 및 테크트리(`techTreeLayout.ts` / `stagePolicyCatalog.ts`)를 완결한다
