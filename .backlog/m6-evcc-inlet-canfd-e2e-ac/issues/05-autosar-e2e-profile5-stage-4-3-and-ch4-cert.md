# 05 — AUTOSAR E2E Profile 5 결함 주입, 4-3 및 ch4-cert 인증 개통

**Spec:** [spec.md](../spec.md)

**What to build:** 가상 CAN-FD 버스 및 `Testbed` 결함 주입기에 **AUTOSAR E2E Profile 5** 결함(1비트 페이로드 오염 CRC-16 `0x1021` 오류, `ΔAC == 0` 동결, `ΔAC > MaxDelta` 프레임 유실, Rx 타임아웃 두절) 주입과 모니터 탭의 CRC/AC 상태 배지를 추가하고, `4-3(AUTOSAR E2E Profile 5: CRC-16 & 8-bit Alive Counter)` 및 `ch4-cert(차량 CAN-FD E2E 안전 버스 인증)` 커리큘럼·매뉴얼·검증 시나리오·골든 시드를 완결한다.

**Blocked by:** `04-can-dbc-matrix-stage-4-2-and-bonus-b4`

**Status:** ready-for-agent

- [ ] 가상 차량 CAN-FD 버스에 **AUTOSAR E2E Profile 5** (`Byte[0..1]` CRC-16/CCITT-FALSE `0x1021` Init `0xFFFF` LE, `Byte[2]` 8-bit AC `0..255`, 암묵적 16-bit `Data ID` LE) 송수신 계산 및 결정론적 결함 주입(CRC 비트 변조, AC 동결 `ΔAC==0`, AC 스킵 `ΔAC>MaxDelta`, 프레임 두절 타임아웃)을 구현한다
- [ ] `Testbed` 결함 주입 패널에 CAN-FD E2E 결함 컨트롤(CRC 오염, AC 동결, 프레임 두절)을 추가하고, 하단 **CAN-FD / E2E 모니터 탭**에 프레임별 `CRC OK/FAIL`, `AC (Δ)`, `TIMEOUT` 배지를 표시한다
- [ ] `4-3` 및 `ch4-cert` 커리큘럼·`Reference Manual`(Profile 5 레이아웃, `Data ID` 포함 순서, `ΔAC` 상태 표 & Mermaid 다이어그램)·검증 시나리오(0→255→0 래핑, 1비트 오염 폐기, 일시 오류 허용 후 연속 AC 동결/타임아웃 시 Failsafe 차단)·누적 골든 시드를 완결한다
