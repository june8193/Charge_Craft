# 04 — 차량 VCU·BMS·OBC DBC 매트릭스, 4-2 및 보너스 ⭐ B4 개통

**Spec:** [spec.md](../spec.md)

**What to build:** 가상 차량 CAN-FD 버스 모델(`0x110 VCU_Status`, `0x120 BMS_Status`, `0x130 OBC_Status`, `0x210 EVCC_OBC_Cmd`, `0x220 EVCC_BMS_Cmd`)의 Intel LE / Motorola BE 혼합 시그널·Factor/Offset 직렬화와 `Testbed` VCU·BMS·OBC 상태 카드를 구현하고, `4-2(VCU·BMS·OBC CAN-FD 매트릭스 & 엔디안 코덱)`와 선택 보너스 `⭐ B4(packed 구조체와 비정렬 접근의 함정)` 커리큘럼·매뉴얼·검증 시나리오·골든 시드를 완결한다.

**Blocked by:** `03-can0-fd-peripheral-and-stage-4-1`

**Status:** ready-for-agent

- [ ] 가상 차량 CAN-FD 버스(`0x110 VCU_Status`, `0x120 BMS_Status`, `0x130 OBC_Status`, `0x210 EVCC_OBC_Cmd`, `0x220 EVCC_BMS_Cmd`)의 결정론적 송수신 주기(`20 ms`/`50 ms`) 및 Intel Little-Endian / Motorola Big-Endian · Factor/Offset 인코딩/디코딩을 구현한다
- [ ] `Testbed` UI에 VCU(기어 위치/충전 허가), BMS(팩 전압·전류·허용전류·릴레이 상태), OBC(상태·실측 전류·온도) 실시간 상태 카드를 추가한다
- [ ] `4-2` 커리큘럼·`Reference Manual` DBC 시그널 규격표·검증 시나리오(LE/BE 바이트 오프셋, Factor/Offset 스케일링, 상한 클램핑, 음수 오프셋 `-40 °C` 경계)·골든 시드를 완결한다
- [ ] 선택 보너스 `⭐ B4(packed 구조체와 비정렬 접근의 함정)`를 테크트리(`ch4` 보너스 가지, 인증·누적 회귀 제외)에 추가하고, 비정렬 버퍼 주소에서도 `RV32IM` HardFault 없이 정확한 필드 추출을 검증하는 시나리오·골든 시드를 완결한다
