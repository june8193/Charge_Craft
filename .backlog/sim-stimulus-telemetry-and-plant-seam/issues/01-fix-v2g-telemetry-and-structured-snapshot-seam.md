# 01 — V2G/SDP 텔레메트리 유실 수정 및 구조화 스냅샷 프로토콜 전환

**Spec:** [spec.md](../spec.md)

**What to build:** Worker 프레임 델타 전송을 평탄 수동 필드 복제에서 구조화된 `Virtual MCU` / `Testbed` 스냅샷 전달(+ 60Hz 피크 보존 `Transferable` 오실로스코프 버퍼 유지)로 전환해, `SimulationClient`를 통과할 때 유실되던 `seccV2gState`, `seccSdpState`, `plc0TcpPeerIp`, `plc0TcpPeerPort` 실시간 텔레메트리가 `Testbed`까지 온전히 도달하도록 복원한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] 실패하는 테스트(Red)로 Worker 프레임 패킹/언패킹 왕복 시 `seccV2gState`, `seccSdpState`, `plc0TcpPeerIp`, `plc0TcpPeerPort`가 유지되는지 먼저 검증한다.
- [ ] `SimulationProtocol`이 수동 평탄 필드 나열 대신 구조화된 스냅샷 단위로 상태를 전달하면서도 기존 `Transferable` 오실로스코프 파형 버퍼 전송 규약을 유지한다.
- [ ] 실시간 `Testbed` 화면이 기본 V2G 상태 폴백 없이 실제 DC 고전압 버스·SDP·V2G 텔레메트리를 표시한다.
- [ ] 시뮬레이션 클라이언트/루프 컨트롤러 및 관련 단위·통합 테스트가 모두 통과한다.
