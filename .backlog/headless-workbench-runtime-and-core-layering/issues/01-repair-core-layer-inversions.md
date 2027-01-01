# 01 — `src/core` → `renderer`/`main` 계층 역전 해소 및 가드 테스트

**Spec:** [spec.md](../spec.md)

**What to build:** 코어 계층이 상위 계층(`main` IPC 계약 타입, `renderer`의 탐색기 트리 모델 및 `Verify` 피드백 모델)을 역참조하는 의존성 역전을 해소해 순수 모델·계약 타입을 코어 계층으로 내리고, 역참조 재발을 막는 자동 경계 검사 단위 테스트를 추가한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] 실패하는 경계 검사 테스트(Red)로 `src/core` 내부의 `src/main`·`src/renderer` 역참조를 먼저 검출한다.
- [ ] 탐색기 트리 모델, `Verify` 피드백 모델, 공유 워크스페이스/보조 창 계약 타입이 코어 계층에 위치하고 `main`·`renderer`가 이를 단방향으로 참조한다.
- [ ] 기존 소비처가 호환되거나 깔끔하게 갱신되며 타입체크와 관련 단위/렌더러 테스트가 모두 통과한다.
- [ ] 자동 계층 경계 검사 테스트가 통과하여 향후 역참조를 차단한다.
