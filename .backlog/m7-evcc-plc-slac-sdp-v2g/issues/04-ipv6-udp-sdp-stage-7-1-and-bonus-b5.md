# 04 — IPv6/UDP SDP Client(15118), 7-1 및 보너스 ⭐ B5 개통

**Spec:** [spec.md](../spec.md)

**What to build:** 가상 SECC에 IPv6 Link-Local(`fe80::/64`) + ICMPv6 NDP + 멀티캐스트(`ff02::1`) UDP `15118` SDP 응답기(`V2GTP 0x9000 → 0x9001`)를 구현하고, `7-1(IPv6/UDP SDP Client)`과 선택 보너스 `⭐ B5(패킷 링버퍼와 인터럽트 경쟁 조건)` 커리큘럼·매뉴얼·검증 시나리오·골든 시드를 완결한다.

**Blocked by:** `03-slac-initiator-crosstalk-stage-6-3-and-ch6-cert`

**Status:** ready-for-agent

- [ ] 가상 SECC가 IPv6/UDP 체크섬과 `V2GTP(0x01, 0xFE, 0x9000)` `Security=0x10`/`Transport=0x00` 요청을 검증하고 SECC IPv6(16B) + TCP 포트를 담은 `0x9001` 응답을 반환하도록 구현한다
- [ ] `7-1` 커리큘럼·`Reference Manual`(IPv6/UDP/V2GTP 8B 헤더 레이아웃 및 체크섬 규칙)·검증 시나리오(정상 추출, 역버전 오류·미응답 재시도 방어)·골든 시드를 완결한다
- [ ] 선택 보너스 `⭐ B5(패킷 링버퍼와 인터럽트 경쟁 조건)`를 테크트리(`ch7` 보너스 가지, 인증·회귀 제외)에 추가하고, 64프레임 버스트 ISR 주입 시 유실·손상 0건을 검증하는 시나리오·골든 시드를 완결한다
