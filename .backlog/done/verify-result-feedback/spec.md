# Spec: Verify 결과 피드백 UX 개선

## Problem Statement (문제 정의)

현재 Charge Craft에서 `Testbed`의 `Verify` 버튼을 눌러 스테이지 검증을 실행하면 다음과 같은 UX 공백이 존재한다:

1. **통과 여부의 불명확성**: `Verify`가 통과(`PASS`)해도 하단 패널이 조용히 닫히고 왼쪽 `Briefing`의 상태 배지만 `ACTIVE`에서 `CLEARED`로 바뀔 뿐이며, Stage `0-1`에서는 스포트라이트 가이드까지 즉시 종료되어 플레이어가 "통과한 것인지, 아무 일도 안 일어난 것인지" 직관적으로 파악하기 어렵다.
2. **시나리오별 채점 결과 비노출**: 내부 `VerificationResult`에는 각 `Verification Scenario`의 통과/실패/대기(`passed` / `failed` / `pending`) 목록이 포함되어 있음에도 화면에 표시되지 않아, 몇 개 중 몇 개가 통과했고 어떤 시나리오에서 막혔는지 한눈에 확인하기 어렵다.
3. **다음 행동 및 회귀 연동 부재**: 통과 직후 새로 해금된 다음 스테이지로 바로 이동하는 CTA가 없어 `Tech Tree`를 직접 열어 확인해야 하며, 백그라운드 누적 회귀 재검증에서 이전 스테이지가 `needs_reverify`로 판정되더라도 Verify 결과 피드백과 즉시 연결되지 않는다.

## Solution (해결 방안)

인터랙티브 프로토타입(`verify_feedback_prototypes.html`)에서 확정된 **안 A (Testbed 인라인 결과 카드 + 통과 시 중앙 클리어 모달)**를 도입한다:

1. **Testbed 인라인 결과 카드**: `Testbed`의 `Verify` 버튼 바로 아래에 마지막 검증 결과(`PASS` / `FAIL` / `BUILD ERROR`), 시나리오별 체크리스트(`✓` / `✕` / `○`), 다음 스테이지·테크 트리·진단 보기 CTA를 상시 표시한다. 코드를 수정하더라도 카드를 유지하면서 `코드 수정됨 · 재검증 필요` 배지를 표시해 직전 결과를 참고하며 수정할 수 있게 한다.
2. **통과 시 중앙 클리어 모달**: 최초 클리어, 회귀 복구, 재통과를 포함한 모든 `PASS` 시점에 중앙 클리어 모달을 띄워 통과 시나리오 요약, 새로 해금된 스테이지 안내, `계속 코드 보기` / `테크 트리 보기` / `다음 스테이지로 이동 →` 버튼을 제공한다. (`FAIL` 및 `BUILD ERROR`에서는 모달을 띄우지 않아 디버깅 흐름을 방해하지 않는다.)
3. **누적 회귀 경고 실시간 연동**: `Verify` 통과 직후 실행되는 백그라운드 누적 회귀 재검증에서 이전 스테이지의 `needs_reverify` 상태가 감지되면, 열려 있는 클리어 모달과 `Testbed` 인라인 `PASS` 카드 모두에 회귀 경고 배너(영향받은 스테이지 목록 및 바로가기)를 실시간으로 함께 표시한다.

## User Stories (사용자 스토리)

1. As a player, I want to see a clear centered clear modal and an inline `PASS` card in the `Testbed` whenever `Verify` passes (including Stage `0-1` and re-verifications), so that I immediately know my firmware passed all verification scenarios.
2. As a player, I want the clear modal and inline `PASS` card to recommend the next unlocked stage with a one-click navigation button (and fall back to `테크 트리 보기` on final stages with no next stage), so that I can continue along the `Abstraction Ladder` without hunting through menus.
3. As a player, I want to dismiss the clear modal via `Esc`, backdrop click, `×`, or `계속 코드 보기` while keeping the inline `PASS` card in the `Testbed`, so that I can review my code or inspect registers and still jump to the next stage later.
4. As a player, I want `Verify` scenario failures (`FAIL`) to show an inline `FAIL` card with `N/M 통과` and per-scenario status (`✓` / `✕` / `○`) alongside the auto-opened bottom diagnostics drawer without a blocking modal, so that I can iterate quickly on fixes.
5. As a player, I want build errors during `Verify` (`BUILD ERROR`) to show a compact inline error summary card in the `Testbed` with a button to focus the diagnostics drawer, so that I understand why verification could not run.
6. As a player, I want the inline result card to stay visible with a `코드 수정됨 · 재검증 필요` badge when I edit code, and reset when I switch stages or start a new `Verify`, so that I can reference the previous scenario breakdown without mistaking it for fresh results.
7. As a player, I want any cumulative regression (`needs_reverify`) detected right after passing a stage to appear immediately inside both the clear modal and the inline `PASS` card with quick navigation to the affected stage, so that I never miss broken earlier firmware modules.

## Implementation Decisions (구현 결정사항)

- **프로토타입 확정 상태 모델** (`verify_feedback_prototypes.html` 기준):
  ```ts
  type VerifyFeedbackOutcome = 'pass' | 'fail' | 'build_error';

  interface VerifyFeedbackState {
    stageId: string;
    outcome: VerifyFeedbackOutcome;
    scenarios: Array<{ id: number; name: string; status: 'passed' | 'failed' | 'pending' }>;
    buildErrorSummary?: string;
    isStale: boolean;
    isInlineDismissed: boolean;
    isModalOpen: boolean;
    regressedStageIds: string[];
  }
  ```
- **모달 노출 정책**:
  - 최초 클리어, 회귀 복구, 이미 클리어된 스테이지 재통과를 구분하지 않고 **`PASS`일 때마다 항상** 중앙 클리어 모달(`isModalOpen = true`)을 표시한다.
  - `FAIL` 및 `BUILD ERROR`에서는 모달을 열지 않는다.
  - `Esc`, 백드롭 클릭, `×` 버튼, `계속 코드 보기`로 모달을 닫아도 `Testbed` 인라인 `PASS` 카드는 유지된다.
- **인라인 결과 카드 수명주기 및 전이 규칙**:
  - `Verify` 시작 시 이전 피드백 상태를 비우고 진행 상태(`Verifying…`)로 전환한다.
  - 플레이어가 코드를 수정하면 기존 피드백을 삭제하지 않고 `isStale = true`로 전환해 `코드 수정됨 · 재검증 필요` 배지를 표시한다.
  - 활성 스테이지를 전환하면 이전 스테이지의 피드백 상태를 초기화(`null`)한다.
  - 인라인 카드의 `×` 버튼을 누르면 `isInlineDismissed = true`로 카드만 숨긴다.
- **다음 스테이지 추천 규칙**:
  - 커리큘럼 의존성 그래프(`CurriculumRegistry` 메타데이터)를 기준으로 현재 스테이지 완료 후 해금되었거나 다음으로 진행할 **메인(비보너스 우선) 미클리어 스테이지**를 추천한다(예: `0-1` → `1-1`).
  - 최종 인증(`ch5-cert`) 등 다음 스테이지가 없는 경우에는 다음 스테이지 이동 버튼 없이 `테크 트리 보기` CTA를 제공한다.
- **누적 회귀(`needs_reverify`) 실시간 연동**:
  - `Verify` 통과 직후 백그라운드 누적 회귀 재검증이 완료되어 `needs_reverify` 상태의 스테이지가 존재하면, 현재 피드백 상태(`stageId`가 일치할 때)에 `regressedStageIds`를 병합하여 열려 있는 클리어 모달과 인라인 `PASS` 카드 모두에 회귀 경고 배너(영향 스테이지 ID 목록 및 해당 스테이지 이동 / 테크 트리 열기)를 표시한다.
- **UI 용어 사전 동기화**:
  - UI 컴포넌트 및 인터랙션 상태 변경 완료 시 `docs/ui-glossary.md`를 동일 작업 내에서 최신화한다.

## Testing Decisions (테스트 결정사항)

- **검증 기준**: 내부 컴포넌트 구조나 private 헬퍼가 아니라, 순수 상태 전이 결과와 사용자 관점의 DOM·상호작용 동작을 검증한다.
- **사전 합의된 테스트 심(Pre-agreed Seams)**:
  1. **Verify 피드백 순수 상태·추천 모델 공개 인터페이스** (결과 반영 · stale 전환 · 스테이지 전환 초기화 · 회귀 경고 병합 · 다음 스테이지 추천 함수군):
     - Catches: `PASS`/`FAIL`/`BUILD ERROR` 상태 전이, 코드 수정 시 stale 전환, 스테이지 전환/재실행 시 초기화, `needs_reverify` 회귀 경고 병합, 커리큘럼 의존성 그래프 기반 다음 메인(비보너스 우선) 미클리어 스테이지 추천 및 최종 인증(`ch5-cert`) 예외 처리 회귀.
     - Misses: React 렌더링, DOM 포커스/키보드 상호작용, CSS 시각 배치, 실제 컴파일러·시뮬레이터 실행.
  2. **`WorkbenchShell` 통합 Verify 워크플로우 테스트 심** (`WorkbenchShell` + `InMemoryStorage`·`NativeCompilerToolchain` 브리지, Testing Library + jsdom):
     - Catches: `Verify` 클릭 후 실제 빌드/시뮬레이션 결과에 따른 `Testbed` 인라인 결과 카드 및 시나리오 체크리스트 렌더링, 통과 시 중앙 클리어 모달 노출·닫기(`Esc`/바깥 클릭/`×`)·다음 스테이지 이동·테크 트리 이동, 코드 수정 시 stale 배지 전환, 실패/빌드 에러 시 모달 미노출 및 하단 진단 패널 연동, 백그라운드 회귀 감지 시 모달·인라인 카드 경고 배너 실시간 표시.
     - Misses: 실제 CSS 애니메이션/오버플로우 픽셀 렌더링 및 Electron 네이티브 창 동작.
- **참고할 기존 테스트 패턴(Prior art)**: 기존 `VerifyWorkflow` 통합 테스트 패턴(`InMemoryStorage` + `NativeCompilerToolchain` 브리지 기반 `WorkbenchShell` 렌더링) 및 순수 모델 단위 테스트 패턴.

## Out of Scope (범위 제외 사항)

- `VerificationRunner` / `PhysicalPinVerifier`의 채점 시나리오 정의 및 판정 로직 변경
- 효과음, 콘페티/파티클 등 별도 오디오·애니메이션 이펙트 추가
- `TechTreeOverlay` 캔버스 레이아웃 및 노드 그래픽 디자인 변경

## Further Notes (기타 참고사항)

- 도메인 어휘(`Testbed`, `Virtual MCU`, `Verification Scenario`, `Chapter Certification`, `Abstraction Ladder`)는 `GLOSSARY.md`를 따르며, 도킹 워크벤치 아키텍처(ADR-0008)를 유지한다.
- 구현 전 `GEMINI.md`의 TDD(Red-Green-Refactor) 원칙을 준수한다.
