# 02 — WorkbenchShell 스테이지 진입 트리거 연동 및 모드 전환 가드

**Spec:** [spec.md](../spec.md)

**What to build:** `WorkbenchShell`의 스테이지 진입 흐름(테크 트리 노드 선택/더블클릭, `VerifyClearModal`·인라인 결과 카드·회귀 경고 배너의 스테이지 이동)에 `StageGoalDialog`를 연동한다. `0-1`은 기존 `SpotlightOverlay`만 유지하고, `1-1` 이상에서는 클리어 여부와 무관하게 진입 시마다 `StageGoalDialog`를 열며, `Build Pipeline`·`Tech Tree & Cert`에서 `Lab & Code`로 단순 복귀(같은 스테이지 유지)할 때는 재오픈하지 않도록 통합 테스트로 검증한다.

**Blocked by:** 01-stage-intro-schema-and-dialog-model

**Status:** ready-for-agent

- [ ] 테크 트리에서 `1-1` 이상 스테이지 진입 시(미클리어·클리어 재진입 모두) `StageGoalDialog`가 자동 표시된다.
- [ ] `VerifyClearModal`, 인라인 결과 카드, 회귀 경고 배너의 스테이지 이동 CTA 클릭 시 대상 스테이지의 `StageGoalDialog`가 표시된다.
- [ ] `0-1` 진입 시 `StageGoalDialog`가 표시되지 않고 기존 `SpotlightOverlay`가 정상 동작한다.
- [ ] `Lab & Code` ↔ `Build Pipeline` / `Tech Tree & Cert` 단순 모드 왕복(같은 스테이지 유지) 시 다이얼로그가 재오픈되지 않는다.
- [ ] `activeMode !== 'lab'` 전환, 세이브 전환, 홈 화면 복귀 시 열려 있던 다이얼로그가 안전하게 닫힌다.
