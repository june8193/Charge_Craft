# Spec: M7 차량 EVCC CP 5% HLC · PLC0 · SLAC Initiator · SDP & ISO 15118-2 세션

## Problem Statement (문제 정의)

M6에서 차량 EVCC의 인렛 제어, CAN-FD + AUTOSAR E2E Profile 5 통신 및 AC 완속 충전(`CP 10~96%`)이 완성되었으나, DC 급속충전을 위한 고수준 디지털 통신(HLC) 계층—**`CP 5%` HLC 모드 분기**, **QCA7000급 `PLC0` 모뎀 FIFO 및 경량 단일 TCP 소켓**, **ISO 15118-3 SLAC Initiator**, **IPv6/UDP SDP Client(`Port 15118`)**, **V2GTP 프레이밍 + ISO 15118-2 EIM 세션 협상(`<v2g_exi.h>`)**, 그리고 **PLC / V2G 패킷 분석기 UI**—이 아직 구현되어 있지 않다.

## Solution (해결 방안)

Virtual MCU에 `PLC0 (0x4000_9000, IRQ_NUM_PLC0 = 4, ISR_PLC0)` L2 원시 Ethernet FIFO 및 경량 단일 TCP 소켓 오프로드를 추가하고, XSD 자동생성 W3C EXI 비트 테이블은 읽기 전용 시스템 오버레이(`<v2g_exi.h>`)로 분리한다. 가상 SECC(SLAC/SDP/ISO 15118-2 응답기 및 다중 충전소 크로스톡 결함 주입기)를 구축해 **Ch 6 (`6-1`~`6-3`, `ch6-cert`)** 및 **Ch 7 (`7-1`, `⭐ B5`, `7-2`, `ch7-cert`)**를 개통하고, 하단 드로어에 **PLC / V2G 패킷 분석기** 탭을 제공한다.

## User Stories (사용자 스토리)

1. As a player in `6-1`, I want my EVCC firmware to detect charger `CP 5%` (`3%~7%`) PWM as Digital HLC mode without breaking existing `10~96%` AC slow charging, initialize `PLC0` (`0x4000_9000`, `ISR_PLC0`), and inspect raw Ethernet frames in the **PLC / V2G Packet Analyzer** tab, so that I establish the PLC data link interface.
2. As a player in `6-2`, I want to parse and serialize 14-byte Ethernet II headers (`EtherType 0x88E1` Big-Endian) and HomePlug GreenPHY MME headers (`MMV`, `MMTYPE` Little-Endian, `FMI`), so that I handle mixed-endian L2 management frames accurately.
3. As a player in `6-3` and `ch6-cert`, I want to implement the ISO 15118-3 SLAC Initiator sequence (`CM_SLAC_PARM` → `CM_START_ATTEN_CHAR` → `10x CM_MNBC_SOUND` → `CM_ATTEN_CHAR` → `CM_SLAC_MATCH`) with `RunID` tracking and defend against neighboring charger crosstalk and mid-session unplug recovery, so that my vehicle pairs reliably with the physically connected charger.
4. As a player in `7-1` and `⭐ B5`, I want to build raw IPv6 Link-Local (`fe80::/64`) + UDP(`15118`) + V2GTP(`0x9000`) SDP Request packets to `ff02::1`, extract the SECC IPv6 address and TCP port from `0x9001` responses (and optionally fix ISR-to-main-loop ring-buffer race conditions in `⭐ B5`), so that I master L3/L4 discovery without heavy OS network stacks.
5. As a player in `7-2` and `ch7-cert`, I want to open a `PLC0` TCP connection to the discovered SECC, frame V2GTP(`0x8001`) messages, and negotiate ISO 15118-2 EIM (`Security=0x10`) sessions (`SupportedAppProtocol` → `SessionSetup` → `ServiceDiscovery` → `PaymentServiceSelection` → `Authorization` → `ChargeParameterDiscovery`) via `<v2g_exi.h>` within `V2G_EVCC_Msg_Timeout`, so that my EVCC is ready for DC power transfer.
6. As a player relying on in-game documentation, I want complete `Reference Manual` (`PLC0`, SLAC MME, SDP/V2GTP, ISO 15118-2) tables, Mermaid state diagrams, `Concepts & Help` entries, and `playtest-charge-craft` verification, so that I progress through Ch 6~7 with zero outside knowledge.

## Implementation Decisions (구현 결정사항)

### 1. `PLC0` (`0x4000_9000`, `IRQ_NUM_PLC0 = 4`, `ISR_PLC0`) 규격
- `PERIPHERAL_WINDOW_SIZE = 0x100` 이내 배치:
  - `+0x00 CR`, `+0x04 SR` (`L2_RXNE`, `LINK_UP`, `TCP_CONN`, `TCP_RXNE`), `+0x08 IER`, `+0x0C ISR` (W1C)
  - `+0x10..+0x14 MAC_LO/HI`, `+0x18 TX_LEN`, `+0x1C TX_FIFO`, `+0x20 RX_LEN`, `+0x24 RX_FIFO`
  - `+0x28..+0x34 NMK[0..3]`, `+0x38..+0x3C NID[0..1]`
  - `+0x40 TCP_CMD` (`1=CONNECT`, `2=SEND`, `3=CLOSE`), `+0x44..+0x50 TCP_PEER_IP[0..3]`, `+0x54 TCP_PEER_PORT`, `+0x58 TCP_TX_LEN`, `+0x5C TCP_TX_FIFO`, `+0x60 TCP_RX_LEN`, `+0x64 TCP_RX_FIFO`
- 아날로그 OFDM 변복조 및 단일 TCP 스트림 상태 머신은 `PLC0` 가상 하드웨어가 담당하며, 플레이어는 `plc.h/.c`, `slac.h/.c`, `sdp.h/.c`, `v2g.h/.c`를 직접 작성한다.

### 2. ISO 15118-3 SLAC 규격 (1차 출처: ISO 15118-3 Annex A, `EVerest/libslac`, `open-plc-utils`)
- Ethernet II (`14B`): `EtherType = 0x88E1` (Big-Endian); HomePlug MME: `MMV = 0x01`, `MMTYPE` (Little-Endian, `[1:0]`: `00=.REQ`, `01=.CNF`, `10=.IND`, `11=.RSP`), `FMI (2B)`.
- SLAC `MMTYPE` 상수: `CM_SLAC_PARM` (`.REQ 0x6064`, `.CNF 0x6065`), `CM_START_ATTEN_CHAR.IND` (`0x606A`), `CM_ATTEN_CHAR` (`.IND 0x606E`, `.RSP 0x606F`), `CM_MNBC_SOUND.IND` (`0x6076`), `CM_SLAC_MATCH` (`.REQ 0x607C`, `.CNF 0x607D`).
- 카운터·타이머: `C_EV_match_MNBC = 10`, `TP_EV_batch_msg_interval = 20..50 ms`, `TT_EV_atten_results = 1200 ms`, `TT_match_response = 200 ms`, `TT_match_sequence = 400 ms`.

### 3. ISO 15118-2 SDP · V2GTP & `<v2g_exi.h>` (1차 출처: ISO 15118-2, `EVerest/libcbv2g`)
- L3/L4 SDP: IPv6 (`0x86DD`, `fe80::/64`), ICMPv6 NDP 응답, Multicast `ff02::1`, UDP Port `15118`.
- V2GTP 헤더 (`8B`, Big-Endian): `Byte[0]=0x01`, `Byte[1]=0xFE`, `Byte[2..3]=PayloadType` (`0x9000` SDP Req `Security=0x10/Transport=0x00`, `0x9001` SDP Res 20B, `0x8001` EXI V2G), `Byte[4..7]=Length`.
- 읽기 전용 `<v2g_exi.h>`는 `SupportedAppProtocol`, `SessionSetup`, `ServiceDiscovery`, `PaymentServiceSelection`, `Authorization`, `ChargeParameterDiscovery` EXI 구조체 직렬화/역직렬화만 제공한다.

### 4. 커리큘럼 · 선택 보너스 · UI
- **Ch 6**: `6-1` (`CP 5%` + `PLC0` FIFO), `6-2` (`0x88E1` MME 코덱), `6-3` (SLAC Initiator), `ch6-cert` (크로스톡 & 재연결 복구 인증).
- **Ch 7**: `7-1` (IPv6/UDP SDP Client), `⭐ B5` (패킷 링버퍼 & 인터럽트 경쟁 조건, 인증/회귀 제외), `7-2` (TCP V2GTP + ISO 15118-2 EIM 협상), `ch7-cert` (SLAC→SDP→V2G 풀 스택 및 `V2G_EVCC_Msg_Timeout` 인증).
- 하단 `DiagnosticsDrawer`에 **PLC / V2G 패킷 분석기 탭** 및 `Testbed` 크로스톡/응답 지연 주입 컨트롤 추가, `docs/ui-glossary.md` 동기화.

## Testing Decisions (테스트 결정사항)

- **사전 합의된 테스트 심 (Pre-agreed Seams)**:
  1. **`SimulationSession` + `PeripheralBus` (`PLC0` L2 FIFO / 경량 TCP 소켓 심)** *(정식 `_start -> main` ELF + `MemoryMap`)*
     - **Catches**: `PLC0` L2 TX/RX FIFO 바이트 정렬·오버플로, `ISR_PLC0` 인터럽트 전달, `NMK/NID` 설정, `TCP_CMD` 연결/송수신 상태 전이 오류.
     - **Misses**: React UI 레이아웃 및 Electron IPC 직렬화.
  2. **`PhysicalPinVerifier` + `CurriculumRegistry` (Ch 6~7 SLAC/SDP/V2G 시나리오 & 누적 회귀 심)** *(정식 ELF + 골든 시드)*
     - **Catches**: `CP 5%` vs `AC 10~96%` 공존 회귀, `0x88E1`/IPv6/UDP/V2GTP 바이트 오프셋·체크섬 오류, 크로스톡 SLAC 혼선, ISO 15118-2 세션 순서·타임아웃 방어 실패.
     - **Misses**: 브라우저 DOM 인터랙션.
  3. **`<v2g_exi.h>` 시스템 코덱 & `WorkspaceCampaignSession` 심** *(Vitest + 실제 `clang` 빌드)*
     - **Catches**: EXI 직렬화/역직렬화 왕복 불일치, `⭐ B5` 64프레임 버스트 ISR 링버퍼 손실/경쟁 조건, Ch 6~7 테크트리 해금 오류.
     - **Misses**: OS 파일시스템 원자적 rename.
  4. **Workbench Renderer UI 심 (`DiagnosticsDrawer` PLC/V2G 분석기 & `TestbedStage` 크로스톡 주입기)** *(Vitest + RTL)*
     - **Catches**: SLAC/SDP/V2GTP 패킷 타임라인 렌더링, 필터링 및 크로스톡/지연 결함 주입 컨트롤 바인딩 누락.
     - **Misses**: 실제 사용자 시각적 폴리싱(플레이테스트로 보완).
- 참고할 기존 테스트 패턴: `IrqCtrlAndInterrupts.test.ts`, `Ch3CertificationAndRegression.test.ts`, `EvseTestbedControls.test.tsx`.

## Out of Scope (범위 제외 사항)

- **M8 범위**: `Ch 8` DC 고전압 전력 시퀀스(`CableCheck`, `PreCharge ±20V`, `CurrentDemand`, `WeldingDetection` & `<60V` 언락) 및 `Final EVCC Master Cert`.
- TLS 1.2/1.3 암호화 핸드셰이크 및 Plug & Charge (`ContractCertificate` / X.509) 인증.
