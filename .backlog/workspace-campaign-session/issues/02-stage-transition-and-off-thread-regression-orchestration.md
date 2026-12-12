# 02 — 원자적 스테이지 전환 및 비동기 회귀 재검증 오케스트레이션

**Spec:** [spec.md](../spec.md)

**What to build:** 헤드리스 워크스페이스 캠페인 세션에 스테이지 선택 전이(스타터 파일 주입/교체, Stage 4 `Makefile` 보장, 에디터 시작 파일 탭 리셋, ELF 캐시 무효화, 즉시 영속화)와 시뮬레이션 트랜스포트 기반의 비동기 `Verification Scenario` 채점·`Chapter Certification` 스냅샷 캡처·`verifiedScenarioRev` 보존 누적 회귀 재검증을 통합한다.

**Blocked by:** `01-headless-session-vfs-layout-and-breakpoint-mutations`

**Status:** ready-for-agent

- [ ] 스테이지 선택 시 스타터 파일 추가/데모 `main.c` 교체 및 Stage 4 `Makefile` 보장이 먼저 세션 VFS·빌드 설정에 반영된 뒤, 다른 스테이지로의 전환이면 메인 에디터가 대상 스테이지 시작 파일 단일 탭으로 초기화(동일 스테이지 재선택은 탭 유지)되고 확정된 최신 파일·빌드 설정·레이아웃이 누락 없이 즉시 영속화된다.
- [ ] 스테이지 전환으로 소스나 빌드 설정이 변경되면 ELF 더티 플래그와 캐시 상태가 즉시 무효화되고 이전 스테이지의 `Verify` 피드백이 초기화된다.
- [ ] 시뮬레이션 워커 프로토콜 및 트랜스포트(워커 어댑터와 인프로세스 테스트 어댑터 모두)가 상관 식별자 기반의 백그라운드 검증 실행을 지원하여, 챕터 누적 회귀 재검증이 UI 스레드 동기 `Virtual MCU` 실행 없이 트랜스포트 너머에서 비동기로 수행된다.
- [ ] `Verify` 통과 시 해당 스테이지의 `clearedAt`과 최신 `verifiedScenarioRev`가 기록되고 `Chapter Certification` 스테이지면 마일스톤 스냅샷이 캡처되며, 이어지는 누적 회귀 재검증에서 재통과한 이전 스테이지의 `clearedAt`과 `verifiedScenarioRev`가 유실되지 않고 보존된다.
- [ ] 회귀 재검증 진행 중 스테이지가 바뀌거나 새 `Verify` 또는 세이브 전환이 발생하면 이전 실행 시퀀스의 지연 결과는 무시되어 현재 피드백이나 진행도를 덮어쓰지 않는다.
- [ ] 헤드리스 세션 심에서 스테이지 전환·인증 스냅샷·비동기 회귀 리비전 보존·경합 취소(stale run) 시나리오 테스트와 타입체크를 모두 통과한다.
