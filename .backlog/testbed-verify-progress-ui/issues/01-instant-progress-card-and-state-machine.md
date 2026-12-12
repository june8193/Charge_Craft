# 01 — 즉시 오픈 Verify 진행 카드 및 순수 상태 머신

**Spec:** [spec.md](../spec.md)

**What to build:** 스테이지별 Verification Scenario 메타데이터 조회 헬퍼(`getStageVerificationScenarios`)를 제공하고, `verifyFeedbackModel`을 단계별 진행 상태 머신(`building` → `testing` → `done`, 빌드 1줄 세부 상태, 시나리오 `running` 상태, 실패 요약, 적응형 페이싱 계산)으로 확장한다. `Testbed`에서 `Verify` 클릭 즉시 통합 카드가 열려 상단 *Turing Complete* 스타일 세그먼트 틱 바(`[BUILD] + [#1..#N]`, 호버/포커스 시 항목명 프리뷰), 1줄 `'펌웨어 빌드'` 상태 행, 최대 높이 제한(~5~6줄) 및 활성/실패 행 자동 스크롤을 지원하는 시나리오 체크리스트를 렌더링하며, `isVerifying` 중 `Sandbox Run` 비활성화와 기존 `PASS`/`FAIL`/`BUILD ERROR` 액션·`stale` 배지·닫기·클리어 모달 수명주기를 모두 보존한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] `getStageVerificationScenarios(stageId)`가 Ch 0~5 및 보너스/인증 전 스테이지의 시나리오 ID·이름 목록을 반환한다.
- [ ] `verifyFeedbackModel`이 `createVerifyBuildingState`, `advanceVerifyBuildPhase`, `formatVerifyBuildStepLabel`, `startVerifyScenarioTesting`, `advanceVerifyScenarioPlayback`, `computeVerifyScenarioStepDelayMs` (`80~200ms/항목`), `openVerifyFeedbackModal`을 제공하고, `applyVerifyBuildError` 시에도 해당 스테이지의 대기(`pending`) 시나리오 목록을 유지해 상단 틱 바를 일관되게 표시한다.
- [ ] `Testbed`에서 `Verify` 전에는 카드가 숨겨져 있고, `Verify` 클릭 즉시 카드가 열리며 `BUILDING` → `TESTING` → 최종 결과 상태로 전환된다.
- [ ] 상단 세그먼트 틱 바(`[BUILD]` + `[#1..#N]`)가 상태별 색상/펄스 스타일로 점등되고, 각 셀 호버·포커스 시 1줄 항목명 프리뷰가 표시된다.
- [ ] `'펌웨어 빌드'` 1줄 행이 현재 빌드 상태와 완료/실패 정보를 표시하고, 시나리오 목록은 `max-height` 제한과 함께 `running` 또는 `failed` 항목으로 자동 스크롤된다.
- [ ] `isVerifying` 중 `Sandbox Run` 버튼이 비활성화되며, 기존 `VerifyFeedbackCard`·`VerifyClearModal` 관련 단위/통합 테스트가 모두 통과한다.
