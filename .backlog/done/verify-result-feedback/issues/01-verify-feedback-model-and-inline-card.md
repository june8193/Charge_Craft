# 01 — Verify 결과 상태 모델 및 Testbed 인라인 결과 카드

Status: resolved

**Spec:** [spec.md](../spec.md)

**What to build:** Verify 결과 피드백 순수 상태·추천 모델과 `Testbed` 내 인라인 결과 카드(`PASS` / `FAIL` / `BUILD ERROR`, 시나리오별 체크리스트, stale 배지, CTA 버튼, `×` 닫기)를 구현해 사용자가 Verify 직후 결과를 즉시 파악할 수 있는 E2E 경로를 만든다.

**Blocked by:** None — can start immediately

- [ ] Verify 피드백 순수 상태 모델이 `PASS`, `FAIL`, `BUILD ERROR` 상태 전이, 코드 수정 시 `isStale` 전환, 스테이지 전환·새 Verify 시작 시 초기화, `×` 닫기 상태를 정확히 처리한다.
- [ ] 다음 스테이지 추천 로직이 커리큘럼 의존성 그래프에서 메인(비보너스 우선) 미클리어 다음 스테이지를 반환하고, 최종 인증(`ch5-cert`) 등 다음 스테이지가 없을 때는 `null`을 반환한다.
- [ ] `Testbed`에서 `Verify`가 통과하면 `Verify` 버튼 아래에 `PASS` 인라인 카드(통과 수 `N/N`, 시나리오별 `✓` 체크리스트, 다음 스테이지 이동 CTA, `테크 트리` CTA, `×` 닫기)가 표시된다.
- [ ] `Verify` 시나리오 실패 시 모달 없이 `FAIL` 인라인 카드(`N/M 통과`, 시나리오별 `✓`/`✕`/`○` 상태, `진단 보기` CTA)가 표시되고 기존 하단 진단 패널 자동 오픈 동작이 유지된다.
- [ ] `Verify` 중 빌드 오류 발생 시 `BUILD ERROR` 인라인 카드(대표 오류 요약, `진단 패널 보기` CTA)가 표시되고 하단 진단 패널이 열린다.
- [ ] Verify 결과 표시 후 코드를 수정하면 인라인 카드는 유지된 채 `코드 수정됨 · 재검증 필요` 배지가 표시되며, 스테이지를 전환하면 카드가 초기화된다.
- [ ] 사전 합의된 순수 모델 단위 테스트 및 `WorkbenchShell` 통합 테스트(Testing Library + jsdom)가 모두 통과한다.
