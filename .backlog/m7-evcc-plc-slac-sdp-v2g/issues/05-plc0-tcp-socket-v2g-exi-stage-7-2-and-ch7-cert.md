# 05 — PLC0 TCP 소켓 · <v2g_exi.h> ISO 15118-2 EIM 협상, 7-2 & ch7-cert 개통

**Spec:** [spec.md](../spec.md)

**What to build:** `PLC0` 경량 단일 TCP 소켓 레지스터(`TCP_CMD`, `TCP_PEER_IP/PORT`, `TCP_TX/RX_FIFO`)와 읽기 전용 `<v2g_exi.h>` EXI 코덱, 가상 SECC ISO 15118-2 EIM 세션 핸들러(`SupportedAppProtocol` → `ChargeParameterDiscovery`)를 구현하고, `7-2` 및 `ch7-cert(SLAC→SDP→V2G 풀 스택 & 타임아웃 인증)`를 완결한다.

**Blocked by:** `04-ipv6-udp-sdp-stage-7-1-and-bonus-b5`

**Status:** ready-for-agent

- [ ] `PLC0` TCP 소켓 레지스터와 읽기 전용 `<v2g_exi.h>`(ISO 15118-2 셋업·파라미터 협상 EXI 코덱)를 구현하고, **PLC / V2G 패킷 분석기 탭**에 V2GTP/ISO 15118-2 메시지 디코딩 요약을 표시한다
- [ ] 가상 SECC가 `SupportedAppProtocol` → `SessionSetup` → `ServiceDiscovery` → `PaymentServiceSelection` → `Authorization` → `ChargeParameterDiscovery` 및 응답 지연(`V2G_EVCC_Msg_Timeout`)을 결정론적으로 시뮬레이션하도록 구현한다
- [ ] `7-2` 및 `ch7-cert` 커리큘럼·`Reference Manual`·검증 시나리오(정상 협상, `FAILED` 응답 및 타임아웃 안전 종료, Ch 6~7 누적 회귀)·골든 시드를 완결한다
