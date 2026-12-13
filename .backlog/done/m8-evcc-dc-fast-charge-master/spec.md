# Spec: M8 차량 EVCC DC 급속충전 시퀀스 통합 & Final EVCC Master 인증

## Problem Statement (문제 정의)

M6(AC 완속 + CAN-FD E2E)와 M7(PLC SLAC + SDP + ISO 15118-2 세션 협상)이 완성되었으나, 충전기 SECC(PLC)와 차량 BMS/VCU(CAN-FD E2E)를 실시간으로 결합하는 **DC 급속충전 고전압 전력 공급 시퀀스**(`CableCheck`, `±20V` `PreCharge` 매칭 후 BMS DC 릴레이 투입, `CurrentDemand` 실시간 루프, `<5A` 무부하 개방, `WeldingDetection`, `<60V` 안전 방전 언락, 충전 중 CAN-FD E2E/CP/과온도 비상 차단) 및 **AC 완속 + DC 급속 단일 펌웨어 Final EVCC Master 인증(`ch8-cert`)**이 아직 구현되어 있지 않다.

## Solution (해결 방안)

가상 SECC 고전압 DC 출력부 및 차량 HV 버스 준물리 동역학(500V 절연 시험, PreCharge 전압 램프, 전류 감쇠, `<60V` 잔류 전압 방전, Testbed 고전압 게이지 & 결함 주입기)을 추가하고, **Ch 8 (`8-1`, `8-2`, `8-3`, `ch8-cert`)**을 구현한다. 단일 지속 워크스페이스에서 `CP 10~96%`(AC OBC)와 `CP 5%`(DC PLC + BMS)가 충돌 없이 공존함을 검증하고, 전체 골든 회귀(`0-1 ~ ch8-cert`, `B1~B5`)와 `playtest-charge-craft` 블라인드 AI 플레이테스트로 EVCC 캠페인을 완결한다.

## User Stories (사용자 스토리)

1. As a player in `8-1`, I want my EVCC to lock the inlet, verify via CAN-FD E2E that the BMS DC relay is `OPEN`, close `S2` (`State C`), and loop `CableCheckReq` until the SECC finishes the 500V insulation test (aborting on `FAILED` or relay mismatch), so that high voltage is never applied to an unsafe cable or battery.
2. As a player in `8-2`, I want my EVCC to run `PreChargeReq` using the BMS pack voltage from CAN-FD E2E, wait strictly until `|V_EVSE - V_Bat| ≤ 20 V` before commanding `EVCC_BMS_Cmd.DcRelayReq = CLOSE`, send `PowerDeliveryReq(Start)`, and bridge `CurrentDemandReq/Res` with `BMS_Status` in real time, so that I prevent lethal inrush arcing.
3. As a player in `8-3`, I want my EVCC on stop to wait for current `< 5 A` before opening `S2` and the BMS relay, complete `WeldingDetection`, unlock the inlet only when `V_bus < 60 V`, and execute `< 50 ms` emergency shutdown + permanent `Fault Latch` if CAN-FD E2E freezes/corrupts, CP drops, or inlet over-temp occurs during charging, so that high-voltage teardown and fault handling are fail-safe.
4. As a player in `ch8-cert`, I want a single `Makefile` SSOT firmware ELF to pass both AC slow (`CP 10~96%` + OBC) and DC fast (`CP 5%` + PLC + BMS) charging cycles plus all safety/E2E fault injections simultaneously, so that I earn the Final EVCC Master Certification.
5. As a player finishing the EVCC campaign, I want all `Reference Manual` sections, `docs/ui-glossary.md`, full golden regression (`0-1 ~ ch8-cert`, `B1~B5`), and blind AI playtest verification completed, so that every stage is self-contained and regression-free.

## Implementation Decisions (구현 결정사항)

### 1. IEC 61851-23 & ISO 15118-2 DC 시퀀스 불변식 (`<v2g_exi.h>` DC 메시지 확장)
- `<v2g_exi.h>` 읽기 전용 오버레이에 `CableCheck`, `PreCharge`, `PowerDelivery`, `CurrentDemand`, `WeldingDetection`, `SessionStop` EXI 직렬화/역직렬화를 포함한다.
- **단계별 엄격 인터락**:
  1. `CableCheck`: `INLET_LOCK_FB == 1` 및 `BMS_Status.DcRelayState == OPEN` 확인 후 `S2 ON` → `500V` 절연 시험(`Ongoing` 대기 → `Finished`, `V2G_EVCC_CableCheck_Timeout = 40 s`).
  2. `PreCharge`: `|EVSEPresentV - BMS.PackVoltage| ≤ 20 V` 충족 **이전에는** `EVCC_BMS_Cmd.DcRelayReq = CLOSE` 금지 (`V2G_EVCC_PreCharge_Timeout = 7 s`) → 매칭 후 릴레이 투입 및 `PowerDelivery(Start)`.
  3. `CurrentDemand`: `BMS_Status` 목표 전압·전류(CAN-FD E2E) ↔ `CurrentDemandReq/Res`(PLC) 실시간 브릿지.
  4. 정상 종료: `PowerDelivery(Stop)` → `I < 5 A` 확인 → `S2 OFF` & `DcRelayReq = OPEN` → `WeldingDetection` → `HV_BUS_VOLT < 60 V` 방전 확인 후에만 `INLET_LOCK_CMD = 0` → `SessionStop`.
  5. 비상 차단: 충전 중 `CAN0` E2E 오류(CRC 오염, AC 동결, 타임아웃), CP 상실, `INLET_TEMP > 85 °C`, IMD 절연 파괴 시 `< 50 ms` 내 전력 차단 + 2단계 영구 `Fault Latch`.

### 2. 단일 지속 워크스페이스 AC/DC 공존 (`ADR-0002`)
- 모드 점퍼 없이 `CP 10~96%`는 AC 완속 경로(`Ch 3~5` `EVCC_OBC_Cmd`), `CP 5%`는 DC 급속 경로(`Ch 6~8` `PLC0` + `EVCC_BMS_Cmd`)로 자동 분기한다.

## Testing Decisions (테스트 결정사항)

- **사전 합의된 테스트 심 (Pre-agreed Seams)**:
  1. **`SimulationSession` + `EvseTestbedModel` (DC 고전압 버스 · 프리차지 램프 · 방전 · 비상 차단 심)** *(정식 `_start -> main` ELF + `MemoryMap`)*
     - **Catches**: `500V` `CableCheck` 램프, `PreCharge` 전압 추종 지연, 전류 감쇠(`<5A`) 및 `<60V` 버스 방전 타임라인, `WeldingDetection` 융착 감지 모델 오류.
     - **Misses**: React UI 게이지 렌더링.
  2. **`PhysicalPinVerifier` + `CurriculumRegistry` (Ch 8 DC 급속 시퀀스 & AC+DC 통합 마스터 인증 · 전 스테이지 골든 회귀 심)** *(정식 ELF + 골든 시드)*
     - **Catches**: `±20V` 도달 전 조기 릴레이 투입, `≥60V` 조기 인렛 언락, `≥5A` 활선 개방, 충전 중 CAN-FD E2E 동결 비상 차단 지연, AC 완속 + DC 급속 공존 회귀 실패.
     - **Misses**: Electron 다중 창 포커스.
  3. **Workbench Renderer UI 심 (`TestbedStage` DC 고전압 게이지·결함 주입기 & `docs/ui-glossary.md`)** *(Vitest + RTL)*
     - **Catches**: HV 버스 전압·전류 게이지, 절연 불량/프리차지 타임아웃/용착 결함 주입 버튼 바인딩 누락.
     - **Misses**: 실제 사용자 시각적 폴리싱(플레이테스트로 보완).
- 참고할 기존 테스트 패턴: `Ch3CertificationAndRegression.test.ts`, `EvseTestbedControls.test.tsx`, `AllStagesGoldenRegression.test.ts`.

## Out of Scope (범위 제외 사항)

- 충전기(EVSE) 캠페인 재도입 (EVCC 완주 후 별도 확장).
- ISO 15118-20 양방향 V2G 및 Plug & Charge TLS 인증서 체인.
