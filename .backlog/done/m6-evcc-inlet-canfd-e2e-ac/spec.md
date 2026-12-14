# Spec: M6 차량 EVCC 인렛 제어 · CAN-FD & AUTOSAR E2E Profile 5 · AC 완속 통합

## Problem Statement (문제 정의)

현재 Charge Craft의 Ch 3~5 커리큘럼과 테스트베드는 충전기(EVSE) 시점의 AC 완속 펌웨어로 구성되어 있다. 그러나 실제 차량 제어기(EVCC, Electric Vehicle Communication Controller) 개발에서 핵심이 되는 **차량 인렛 제어(CP PWM 듀티 측정, S2 스위치, 인렛 잠금 액추에이터·피드백, PP/PD 감지)**, **차량 내부 CAN-FD(최대 64바이트) 통신**, **AUTOSAR E2E Profile 5 무결성 검증(`CRC-16 0x1021` + `8-bit Alive Counter`)**, 그리고 이를 기반으로 한 **AC 완속 OBC·VCU·BMS 연동 및 CAN-FD/E2E 모니터 UI**가 아직 구현되어 있지 않다.

## Solution (해결 방안)

기초 MCU·HAL·분할 빌드 계층(`Ch 0~2`)은 그대로 보존(핀 라벨만 EVCC 기준으로 정렬)하고, `Ch 3~5`를 차량 EVCC 본편으로 전환·확장한다.
- **Ch 3 (차량 인렛 & CP/PP)**: `Makefile` SSOT 전환, `TIM0` 입력 캡처를 통한 CP 1 kHz PWM 듀티 측정 및 `S2` 스위치(`State B ↔ C`), `PP/PD` 커넥터 감지 및 인렛 잠금(`Lock`/`Feedback`) 제어를 개통한다.
- **Ch 4 (차량 내부 CAN-FD & AUTOSAR E2E Profile 5)**: Virtual MCU에 `CAN0 (0x4000_8000)` CAN-FD 64B 컨트롤러와 `ISR_CAN0`를 추가하고, `VCU/BMS/OBC` DBC 매트릭스(Intel LE / Motorola BE 혼합) 및 AUTOSAR E2E Profile 5(`CRC-16 0x1021` + `8-bit AC` + 암묵적 `Data ID` + Rx 타임아웃)를 구현하며, 하단 **CAN-FD / E2E 모니터 탭**으로 실시간 관측을 제공한다.
- **Ch 5 (EVCC 안전 보호 & AC 완속 통합)**: VCU 기어 `P` 인터락, 인렛 과온도 `100 ms` 차단, `WDT` 및 2단계 `Fault Latch`, 그리고 `min(CP, PP, BMS)` 기반 CAN-FD E2E `OBC` 전류 지령을 통합해 AC 완속 EVCC 마스터 인증(`ch5-cert`)을 완결한다.

## User Stories (사용자 스토리)

1. As a player migrating from an existing save or starting fresh, I want `Ch 0~2` MCU/HAL fundamentals preserved with EVCC-aligned pin labels and my v4 save progress (`0-1 ~ ch2-cert`) safely preserved while Ch 3+ transitions to `needs_reverify` under `schemaVersion` v5, so that I never lose foundational progress.
2. As a player in Ch 3 (`3-1`, `3-2`, `3-3`, `⭐ B2`, `ch3-cert`), I want to measure charger CP 1 kHz PWM duty via `TIM0` input capture, drive the `S2` switch (`State B ↔ C`), detect `PP/PD` plug state, and actuate/verify the inlet lock motor (`INLET_LOCK_CMD`/`FB`), so that I master vehicle-side physical inlet interfacing.
3. As a player in `4-1`, I want to initialize the `CAN0` CAN-FD controller (`0x4000_8000`, `ISR_CAN0`), configure 11-bit ID mask filters and TX/RX FIFOs, and inspect live frames in a dedicated **CAN-FD / E2E Monitor** tab, so that I can build a reliable `can.h/.c` driver from the Reference Manual.
4. As a player in `4-2` and `⭐ B4`, I want to pack and unpack `VCU_Status`, `BMS_Status`, `OBC_Status`, `EVCC_OBC_Cmd`, and `EVCC_BMS_Cmd` signals mixing Intel Little-Endian and Motorola Big-Endian byte orders with Factor/Offset scaling (and optionally debug packed struct alignment/unaligned HardFault traps in `⭐ B4`), so that I handle real automotive DBC layouts safely.
5. As a player in `4-3` and `ch4-cert`, I want to implement **AUTOSAR E2E Profile 5** (`CRC-16/CCITT-FALSE 0x1021` LE, `8-bit Alive Counter`, implicit `Data ID`, `ΔAC` freeze/skip detection, and Rx timeout failsafe) and withstand injected bus corruptions, so that safety-critical vehicle commands never act on stale or corrupted CAN-FD frames.
6. As a player in Ch 5 (`5-1`, `5-2`, `⭐ B3`, `5-3`, `ch5-cert`), I want to enforce VCU Gear `P` interlock, inlet NTC over-temperature (`> 85 °C`) `100 ms` `S2` cutoff, `WDT` recovery, two-tier `Fault Latch`, and complete AC slow charging (`min(CP 10~96%, PP, BMS)` → CAN-FD E2E `OBC` current control & inlet lock/unlock) in a single firmware codebase, so that my EVCC passes full AC slow certification.
7. As a player relying exclusively on in-game documentation, I want complete `Reference Manual` register/DBC/E2E tables, `Concepts & Help` entries, 3-tier hints, `docs/ui-glossary.md` parity, and golden-verified scenarios validated by blind AI playtesting, so that I can finish M6 with zero outside knowledge.

## Implementation Decisions (구현 결정사항)

### 1. 도메인 문서 · ADR · 세이브 마이그레이션 (`v4 → v5`)
- `GLOSSARY.md`에 차량 `EVCC`, `CAN-FD`, `AUTOSAR E2E Profile 5`, 인렛 잠금(`Inlet Lock`), `S2` 스위치 용어를 반영하고 `ADR-0011`에 차량 EVCC 전면 전환 및 M6~M8 분할 경계를 기록한다.
- `SaveMigration`에 `schemaVersion` 4 → 5 순차 업캐스터를 추가한다:
  - `0-1 ~ ch2-cert` 및 `b1`의 클리어 상태와 스냅샷은 그대로 보존한다.
  - 기존 Ch 3+ (`3-1` 이후) 클리어 이력은 EVCC 전환에 따라 비차단 `needs_reverify`로 전환한다.

### 2. `TIM0` 입력 캡처 & 차량 인렛 준물리 모델 (`ADR-0003`)
- **`TIM0` (`0x4000_5000`) 입력 캡처 확장**:
  - `+0x1C IC_PERIOD` (R: CP 1주기 10 MHz 사이클 수), `+0x20 IC_HIGH` (R: CP High 구간 사이클 수), `+0x24 IC_SR` (R/W1C: 캡처 완료 플래그).
- **EVCC GPIO & ADC0 핀맵**:
  - GPIO: `Pin 0` (OUT) `S2_SWITCH`, `Pin 1` (OUT) `STATUS_LED`, `Pin 2` (OUT) `FAULT_LED`, `Pin 3` (OUT) `INLET_LOCK_CMD`, `Pin 8` (IN) `INLET_LOCK_FB`.
  - ADC0: `CH0` `CP_VOLT`, `CH1` `PP_PD_VOLT`, `CH2` `HV_BUS_VOLT`, `CH3` `INLET_TEMP` (NTC).
- **준물리 인렛 잠금**: `INLET_LOCK_CMD` 변경 후 결정론적 기계식 잠금 지연 후 `INLET_LOCK_FB`가 반영되며, 잠금 구속(Stall) 결함 주입 시 `INLET_LOCK_FB`가 `0`으로 고착된다.

### 3. `CAN0` (`0x4000_8000`, `IRQ_NUM_CAN0 = 3`, `ISR_CAN0`) CAN-FD 64B 규격
- `PERIPHERAL_WINDOW_SIZE = 0x100` 이내에 배치한다:
  - `+0x00 CR` (`EN`, `FDF`, `BRS`, `LOOPBACK`), `+0x04 SR` (`RXNE`, `TX_EMPTY`, `BUS_OFF`, `ERR_CNT`), `+0x08 IER`, `+0x0C ISR` (W1C), `+0x10 BTIM`
  - `+0x14..+0x30 FILT0..3_ID` / `FILT0..3_MASK` (4뱅크 수신 ID 마스크 필터)
  - `+0x40 TX_ID`, `+0x44 TX_DLC` (`bit4=FDF`, `bit5=BRS`, `[3:0]=DLC`), `+0x48..+0x84 TX_DATA[0..15]` (64B)
  - `+0x90 RX_ID`, `+0x94 RX_DLC`, `+0x98..+0xD4 RX_DATA[0..15]` (64B)
- **ISO 11898-1:2015 DLC 매핑**: `0..8 → 0..8B`, `9 → 12B`, `10 → 16B`, `11 → 20B`, `12 → 24B`, `13 → 32B`, `14 → 48B`, `15 → 64B`.
- 읽기 전용 시스템 오버레이(`<mcu.h>`)에는 `CAN0` MMIO 구조체/베이스 매크로와 `ISR_CAN0` 약한 심볼만 노출하며, `can.h/.c`, `e2e.h/.c`, `inlet.h/.c`는 플레이어가 직접 작성한다.

### 4. 차량 내부 CAN-FD DBC 매트릭스 & AUTOSAR E2E Profile 5
- **AUTOSAR E2E Profile 5 (1차 출처: AUTOSAR SWS E2E Library Profile 5)**:
  - `Byte[0..1]`: `CRC-16/CCITT-FALSE` (Poly `0x1021`, Init `0xFFFF`, XorOut `0x0000`, **Little-Endian**)
  - `Byte[2]`: `8-bit Alive Counter` (`0x00 ~ 0xFF` 순환)
  - `Byte[3..N-1]`: 사용자 시그널 페이로드
  - **암묵적 `Data ID` (16-bit, Little-Endian)**: 와이어에 전송하지 않고 `Byte[2..N-1]` 뒤에 `DataID_Lo`, `DataID_Hi` 순서로 이어서 CRC를 계산한다.
  - **Rx ΔAC 판정**: `ΔAC = (Rx - Last) & 0xFF` (`1` 정상, `0` 중복/동결, `> MaxDelta` 시퀀스 유실 오류) 및 Rx 타임아웃 감지.
- **차량 DBC 프레임 맵**:
  - `0x110 VCU_Status` (`DLC 9`/12B, `DataID 0x1101`, 20 ms): `GearPos` (`P=0, R=1, N=2, D=3`), `ChargePermission`, `VehicleSpeed_01kph` (Motorola BE 16-bit)
  - `0x120 BMS_Status` (`DLC 10`/16B, `DataID 0x1201`, 20 ms): `PackVoltage_01V` (LE), `PackCurrent_01A` (LE signed, Offset `-400.0A`), `TargetVoltage_01V` (BE), `MaxChargeCurrent_01A` (LE), `DcRelayState` (`0=OPEN, 1=CLOSED, 2=WELDED`), `BmsFault`
  - `0x130 OBC_Status` (`DLC 9`/12B, `DataID 0x1301`, 50 ms): `ObcState`, `AcPresentCurrent_01A` (LE), `ObcTemp_C` (Offset `-40°C`)
  - `0x210 EVCC_OBC_Cmd` (`DLC 9`/12B, `DataID 0x2101`, 50 ms): `ObcEnable`, `MaxAcCurrent_01A` (LE)
  - `0x220 EVCC_BMS_Cmd` (`DLC 9`/12B, `DataID 0x2201`, 20 ms): `ChargeMode` (`0=NONE, 1=AC, 2=DC`), `DcRelayReq`, `EvseMaxVoltage_01V` (BE), `EvseMaxCurrent_01A` (LE), `EvsePresentV_01V` (LE)

### 5. 커리큘럼(Ch 3~5), 선택 보너스 & UI 계측기
- **스테이지 구성 (`1 스테이지 = 1 신규 학습 축`)**:
  - `Ch 3`: `3-1` (+ `⭐ B2`), `3-2` (CP 듀티 & `S2`), `3-3` (`PP/PD` & 인렛 `Lock`), `ch3-cert`
  - `Ch 4`: `4-1` (`CAN0` 개통 & 필터/FIFO), `4-2` (DBC LE/BE 매트릭스 + `⭐ B4 packed 구조체·비정렬`), `4-3` (E2E Profile 5 CRC-16/AC/Timeout), `ch4-cert`
  - `Ch 5`: `5-1` (기어 `P`·과온도 `100 ms` 차단 + `⭐ B3`), `5-2` (`WDT` + 2단계 Fault Latch), `5-3` (AC 완속 통합 `min(CP, PP, BMS)` → `OBC`), `ch5-cert`
- 선택 보너스(`B1`, `B2`, `B3`, `B4`)는 `Chapter Certification` 및 누적 회귀에서 제외한다.
- 하단 `DiagnosticsDrawer`에 **CAN-FD / E2E 모니터 탭**(ID, DLC, Raw Hex, CRC-16 OK/FAIL, AC Δ, Timeout 배지)을 추가하고, `Testbed`에 인렛 잠금/`S2` 상태, VCU·BMS·OBC 카드 및 E2E 결함 주입기를 추가하며 `docs/ui-glossary.md`를 동기화한다.

## Testing Decisions (테스트 결정사항)

- 검증 기준: Vitest 격리 환경에서 실제 네이티브 `clang`/`ld.lld`와 결정론적 `RV32IM` 시뮬레이터를 사용하여 공개 인터페이스 및 외부 관찰 동작을 Red-Green-Refactor TDD로 검증한다.
- **사전 합의된 테스트 심 (Pre-agreed Seams — `/ticket-runner`가 추가 질의 없이 직접 사용)**:
  1. **`SimulationSession` + `PeripheralBus` (`TIM0 IC` / 인렛 / `CAN0` CAN-FD 심)** *(정식 `_start -> main` ELF + `MemoryMap`)*
     - **Catches**: `TIM0` 입력 캡처 사이클 오차, 인렛 잠금 지연·구속 고착 누락, `CAN0` DLC(`0..15 → 0..64B`) 매핑·ID 마스크 필터·TX/RX FIFO 오버플로·`ISR_CAN0` 선점·Bus-Off 동작 오류.
     - **Misses**: React 렌더러 UI 레이아웃 및 Electron IPC 직렬화.
  2. **`PhysicalPinVerifier` + `CurriculumRegistry` (Ch 3~5 EVCC 시나리오 · E2E 결함 · 누적 회귀 심)** *(정식 ELF + 골든 펌웨어 시드)*
     - **Catches**: CP 듀티 판독(`10~96%` vs `5%`), 인렛 잠금 실패 차단, DBC LE/BE 시그널 패킹 오류, E2E Profile 5(1비트 CRC 오염, `ΔAC==0` 동결, 유실, Rx 타임아웃) 방어 실패, AC 완속(`min(CP, PP, BMS)` → OBC) 및 Ch 3~5 누적 인증·골든 회귀 실패.
     - **Misses**: 실제 브라우저 DOM 인터랙션 및 오실로스코프 캔버스 픽셀 렌더링.
  3. **`SaveMigration` + `WorkspaceCampaignSession` (v4→v5 업캐스트 & 테크트리 해금 심)** *(`InMemoryStorage`)*
     - **Catches**: v4 세이브 로드 시 `0-1 ~ ch2-cert` 진행도 유실, Ch 3+ EVCC 전환 스테이지의 `needs_reverify` 누락, `⭐ B4`/`⭐ B3` 선택 보너스의 인증·회귀 오염.
     - **Misses**: OS 로컬 파일시스템 원자적 rename.
  4. **Workbench Renderer UI 심 (`TestbedStage`, `DiagnosticsDrawer`, `TechTreeOverlay`)** *(Vitest + RTL)*
     - **Catches**: 인렛 잠금/S2 컨트롤, VCU·BMS·OBC 상태 카드, CAN-FD/E2E 모니터 탭(ID/DLC/Hex/CRC·AC 배지) 및 E2E 결함 주입 버튼 렌더링·상태 바인딩 누락.
     - **Misses**: Electron 다중 창 포커스 및 실제 사용자 시각적 폴리싱(플레이테스트로 보완).
- 참고할 기존 테스트 패턴(Prior art): `IrqCtrlAndInterrupts.test.ts`, `Ch3CertificationAndRegression.test.ts`, `WorkspacePersistence.test.ts`, `EvseTestbedControls.test.tsx`, `DatasheetAndBriefing.test.tsx`.

## Out of Scope (범위 제외 사항)

- **M7 범위**: `CP 5%` HLC 분기, `PLC0 (0x4000_9000)` 모뎀 FIFO/TCP 소켓, ISO 15118-3 SLAC Initiator, IPv6/UDP SDP Client(`15118`), TCP V2GTP(`0x8001`), `<v2g_exi.h>` ISO 15118-2 EIM 세션 및 PLC/V2G 패킷 분석기 UI.
- **M8 범위**: `Ch 8` DC 급속 시퀀스(`CableCheck`, `PreCharge ±20V`, `CurrentDemand`, `WeldingDetection` & `<60V` 언락) 및 `Final EVCC Master Cert`.
- 충전기(EVSE) 캠페인 재도입(EVCC 완주 후 별도 트랙으로 진행).

## Further Notes (기타 참고사항)

- 모든 물리 지연(인렛 잠금, `100 ms` 차단), CAN-FD 버스 주기(`20 ms`/`50 ms`), E2E 결함(CRC 오염, AC 동결, 유실, 타임아웃)은 `ADR-0003`에 따라 난수 없이 결정론적으로 동작한다.
- 모든 신규 스테이지·매뉴얼·시나리오는 `design-charge-craft-content` 3~4단계에 따라 인게임 자족(Zero-Outside-Knowledge) 원칙과 `playtest-charge-craft` 블라인드 AI 플레이테스트를 통과해야 한다.
