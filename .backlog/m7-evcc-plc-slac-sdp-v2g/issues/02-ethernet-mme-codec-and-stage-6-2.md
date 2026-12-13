# 02 — Ethernet II & HomePlug MME(0x88E1) 코덱 및 6-2 개통

**Spec:** [spec.md](../spec.md)

**What to build:** 가상 SECC 모뎀이 `EtherType 0x88E1` HomePlug GreenPHY MME 프레임을 송수신하도록 확장하고, 혼합 엔디안(Ethernet II `0x88E1` Big-Endian + MME `MMTYPE` Little-Endian) 파싱·직렬화 및 비규격 EtherType/손상 길이 방어를 검증하는 `6-2` 커리큘럼·`Reference Manual`·검증 시나리오·골든 시드를 완결한다.

**Blocked by:** `01-plc0-l2-fifo-cp5-and-stage-6-1`

**Status:** ready-for-agent

- [ ] 가상 PLC 버스에서 14B Ethernet II 헤더(`0x88E1` BE) 및 HomePlug MME 헤더(`MMV=0x01`, `MMTYPE` LE, `FMI`) 송수신 검증기를 구현한다
- [ ] `6-2` 커리큘럼·`Reference Manual`(L2/MME 바이트 오프셋 및 혼합 엔디안 표)·`Concepts & Help`·3단계 힌트·검증 시나리오(유니캐스트 응답 조립, 타 EtherType/손상 길이 무시)·골든 시드를 완결한다
