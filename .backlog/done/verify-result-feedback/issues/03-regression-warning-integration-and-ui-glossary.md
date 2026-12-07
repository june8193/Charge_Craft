# 03 — 누적 회귀 경고 실시간 연동 및 UI 용어 사전 최신화

Status: resolved

**Spec:** [spec.md](../spec.md)

**What to build:** `Verify` 통과 직후 백그라운드에서 실행되는 누적 회귀 재검증 결과(`needs_reverify`)를 열려 있는 클리어 모달과 `Testbed` 인라인 `PASS` 카드의 경고 배너에 실시간 반영하고, `docs/ui-glossary.md`를 최신화한다.

**Blocked by:** 02-verify-clear-modal-and-next-stage-cta

- [ ] `Verify` 통과 직후 백그라운드 누적 회귀 재검증에서 하나 이상의 이전 스테이지가 `needs_reverify`로 판정되면, 현재 스테이지 피드백 상태에 `regressedStageIds`가 병합된다.
- [ ] 회귀가 감지된 경우 열려 있는 중앙 클리어 모달과 `Testbed` 인라인 `PASS` 카드 모두에 회귀 경고 배너(영향받은 스테이지 ID 목록 및 해당 스테이지로 바로 이동하거나 테크 트리를 여는 액션)가 실시간으로 표시된다.
- [ ] 누적 회귀가 발생하지 않은 정상 통과 시에는 회귀 경고 배너가 표시되지 않는다.
- [ ] 사용자가 스테이지를 전환한 뒤 이전 백그라운드 재검증 응답이 뒤늦게 도착하더라도 현재 스테이지의 피드백 상태를 오염시키지 않는다.
- [ ] `docs/ui-glossary.md`에 새로 추가된 Verify 인라인 결과 카드, 중앙 클리어 모달, `코드 수정됨 · 재검증 필요` stale 배지 및 회귀 경고 연동 상태가 최신화된다.
- [ ] 순수 모델 단위 테스트 및 `WorkbenchShell` 회귀 연동 통합 테스트가 모두 통과한다.
