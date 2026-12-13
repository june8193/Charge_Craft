# 01 — PLC0 L2 FIFO · CP 5% HLC 분기 및 6-1 개통

**Spec:** [spec.md](../spec.md)

**What to build:** Virtual MCU에 `PLC0 (0x4000_9000, IRQ_NUM_PLC0 = 4, ISR_PLC0)` L2 원시 Ethernet FIFO 인터페이스와 읽기 전용 `<mcu.h>` 구조체를 추가하고, `CP 5%` HLC 모드 감지(기존 `10~96%` AC 완속 모드와 충돌 없는 자동 분기) 및 하단 드로어의 **PLC / V2G 패킷 분석기 탭**과 `6-1` 커리큘럼·데이터시트·검증 시나리오·골든 시드를 E2E로 개통한다.

**Blocked by:** None — can start immediately *(M6 완료 전제)*

**Status:** ready-for-agent

- [ ] `PLC0 (0x4000_9000)` L2 레지스터(`CR`, `SR`, `IER`, `ISR` W1C, `MAC_LO/HI`, `TX_LEN/FIFO`, `RX_LEN/FIFO`, `NMK`, `NID`) 및 `IRQ_NUM_PLC0 = 4`(`crt0` 약한 심볼 `ISR_PLC0`)를 구현하고 `<mcu.h>`에 노출한다
- [ ] `CP 5%`(`3%~7%`) PWM 입력 시 기존 `10~96%` AC 완속 모드 회귀 없이 HLC 모드로 분기해 `PLC0` 송수신을 검증하는 `6-1` 커리큘럼·데이터시트·60~1518B 경계 시나리오·골든 시드를 완결한다
- [ ] 하단 `DiagnosticsDrawer`에 **PLC / V2G 패킷 분석기 탭**(L2 방향, EtherType, 프레임 길이, Raw Hex)을 추가하고 관련 시뮬레이션·UI 테스트를 통과한다
