# Spec: Testbed Verify 단계별 진행 현황 UI

## Problem Statement (문제 정의)

현재 `Testbed`에서 `Verify` 버튼을 클릭하면 기존 `테스트베드 Verify 인라인 결과 카드 (VerifyFeedbackCard)`가 즉시 사라지고, 버튼 라벨만 `Verifying…`으로 바뀐 뒤 메인 프로세스 빌드(`Build Pipeline`)와 워커 시뮬레이션이 모두 완료될 때까지 어떤 단계가 진행 중인지 시각적으로 알 수 없다. 모든 검증이 끝난 순간에야 최종 결과 카드와 `Verify 클리어 모달 (VerifyClearModal)`이 한 프레임에 동시에 나타난다.

이로 인해 플레이어는 다음과 같은 불편을 겪는다:
- `Verify` 실행 중 현재 펌웨어 빌드 단계(Makefile 확인, 컴파일, 링크)를 지나고 있는지, 아니면 `Verification Scenario`를 실행 중인지 구분할 수 없다.
- *Turing Complete*처럼 각 테스트 케이스가 순차적으로 통과(PASS) 또는 실패(FAIL)로 점등되는 피드백이 없어, 몇 개의 테스트 중 어디까지 통과했고 어디서 멈췄는지 직관적으로 체감하기 어렵다.
- 시나리오 실패 시 하단 `진단·디버그 드로어 (DiagnosticsDrawer)`를 별도로 확인해야 실패 원인 요약(기대값/실제값·핀 불일치 등)을 파악할 수 있다.

## Solution (해결 방안)

`테스트베드 Verify 인라인 결과 카드 (VerifyFeedbackCard)`를 **실시간 단계별 진행 현황 + 최종 결과 통합 카드**(안 A)로 개선한다.

- **노출 시점 (안 A)**: `Verify` 실행 전에는 카드를 숨겨 아래 `테스트베드 PCB 그래픽 보드 (TestbedPcbBoard)`와 Sandbox 실험 공간을 가리지 않으며, `Verify` 클릭 즉시 카드가 열려 진행 현황을 표시하고 완료 후 자연스럽게 최종 결과 카드(`PASS` / `FAIL` / `BUILD ERROR`)로 전환된다.
- **상단 세그먼트 틱 바 (*Turing Complete* 스타일)**: `[BUILD]` 블록과 각 시나리오 블록(`[#1]..[#N]`)을 상단에 나란히 배치하여 전체 진행 위치를 한눈에 보여주고, 블록 호버/포커스 시 1줄 항목명 프리뷰를 표시한다.
- **빌드 1줄 세부 상태 (방식 1)**: `'펌웨어 빌드'` 1줄 행 안에서 실제 빌드 파이프라인 진행에 맞춰 우측 라벨이 `Makefile 확인 → 컴파일 (.c → .o) → 링크 (ld.lld) → 완료 (N ms)` (실패 시 실패 단계 명시)로 실시간 전환된다.
- **시나리오 순차 점등 & 실시간 보드 연동**: 실행된 `Verification Scenario`들을 항목 수에 따라 자동 조절된 간격(`80~200ms/항목`, 전체 약 `0.4~1.1초`)으로 순차 점등하며, 각 시나리오 시점의 실제 `Virtual MCU` 스냅샷을 반영해 아래 `TestbedPcbBoard`, 2×2 하드웨어 LED·입출력 카드, 전압 및 클럭 표시부가 함께 실시간으로 반응한다.
- **인라인 실패 요약 & 다수 항목 자동 스크롤**: 실패한 시나리오 행 바로 아래에 간결한 원인 요약을 표시(기존 하단 `DiagnosticsDrawer` 자동 오픈 및 줄 점프 유지)하며, 7~14개 항목이 있는 스테이지에서도 PCB 보드를 가리지 않도록 목록 높이를 약 5~6줄(`max-height`)로 제한하고 활성/실패 행으로 자동 스크롤한다. 전체 통과(`PASS`) 시 마지막 초록 점등을 약 `350ms` 보여준 뒤 `VerifyClearModal`을 연다.

## User Stories (사용자 스토리)

1. As a player, I want the Testbed inline card to stay hidden before Verify and open immediately when I click Verify, so that my Sandbox PCB board stays unobstructed while I experiment yet gives instant feedback upon verification.
2. As a player, I want to see the single-line firmware build step update through Makefile check, compile, and link phases with elapsed time or exact failure stage, so that I immediately know whether a failure happened in the build pipeline or during runtime testing.
3. As a player, I want a Turing Complete-style segmented tick bar (`[BUILD]` + `[#1..#N]`) at the top of the card with hover/focus step previews, so that I can see overall verification progress at a glance.
4. As a player, I want each Verification Scenario to light up sequentially as running/passed/failed while the Testbed PCB board, LEDs, voltages, and clock update with each scenario's Virtual MCU state, so that I can visually observe how my firmware behaves across test cases.
5. As a player, I want a concise failure summary directly beneath the failed scenario row alongside the automatic DiagnosticsDrawer open, so that I can grasp why a test failed right inside Testbed without losing deep-link diagnostics.
6. As a player, I want prior passed scenarios to remain marked passed and the interrupted scenario to be marked failed when a HardFault or timeout occurs mid-verification, so that I know how far my firmware progressed before crashing or hanging.
7. As a player, I want the scenario list to have a bounded height (~5–6 rows) and auto-scroll to the running or failed item on stages with 7–14 scenarios (such as Chapter Certification stages), so that the live PCB board remains visible below the card.
8. As a player, I want a brief ~350ms confirmation beat after all scenarios turn green before the VerifyClearModal opens, and for pending animations to cancel cleanly if I switch stages, reset, return home, or re-run Verify, so that UI transitions feel responsive and never leak stale state.
9. As a player, I want background cumulative regression rechecks after PASS to run silently without altering the active build progress UI, so that my current stage feedback stays accurate and uncluttered.

## Implementation Decisions (구현 결정사항)

### 1. 레이아웃 및 빌드 단계 표시 규칙
- 인터랙티브 프로토타입(`verify-progress-prototype.html` 안 A 및 `verify-build-step-prototype.html` 방식 1)에서 확정된 구조를 따른다.
- `Verify` 클릭 즉시 카드가 열리며 `BUILDING` → `TESTING` → `PASS` / `FAIL` / `BUILD ERROR` 상태로 전이한다.
- `'펌웨어 빌드'` 1줄 행 우측 라벨은 스테이지의 빌드 시스템 활성화 여부(Makefile 사용 스테이지 여부)에 따라 `1/3 Makefile 확인… → 2/3 컴파일 (.c → .o)… → 3/3 링크 (ld.lld)…` 또는 `1/2 컴파일 (.c → .o)… → 2/2 링크 (ld.lld)…`로 표시하고, 완료 시 `완료 (N ms)` 및 세부 단계 요약, 실패 시 실패 단계(`Makefile 규칙 실패`, `clang 컴파일 실패`, `ld.lld 링크 실패`)를 표시한다.
- `Verify` 진행 중(`isVerifying`)에는 충돌 방지를 위해 `Sandbox Run` 버튼을 비활성화하고, `Verify` 버튼 라벨에도 현재 진행 단계(`Compiling…`, `Linking ELF…`, `Verifying (K/N)…`)를 반영한다.

### 2. 핵심 상태 모델 및 타입 형태 (프로토타입 출처: `verify-progress-prototype.html`, `verify-build-step-prototype.html`)
```ts
export type VerifyBuildProgressPhase = 'makefile' | 'compile' | 'link';
export type VerifyFeedbackPhase = 'building' | 'testing' | 'done';
export type VerifyFeedbackOutcome = 'in_progress' | 'pass' | 'fail' | 'build_error';
export type VerifyScenarioItemStatus = 'passed' | 'failed' | 'running' | 'pending';

export interface VerifyBuildStepState {
  status: 'pending' | 'running' | 'passed' | 'failed';
  hasMakefileStage: boolean;
  activePhase: VerifyBuildProgressPhase | null;
  failedStage?: BuildStage;
  elapsedMs?: number;
}

export interface VerifyFeedbackScenario {
  id: number;
  name: string;
  status: VerifyScenarioItemStatus;
  failureSummary?: string;
}
```
- `applyVerificationResult`와 `applyVerifyBuildError`의 기존 기본 동작(호출 시 즉시 완료 상태 생성 등)과의 하위 호환성을 유지하면서, 선택적 옵션(`openModal`, `buildStep` 등)을 통해 단계적 재생 후 모달 오픈(`openVerifyFeedbackModal`)과 빌드 메타데이터 보존을 지원한다.
- `BUILD ERROR` 발생 시에도 해당 스테이지의 대기(`pending`) 시나리오 목록을 유지하여 상단 세그먼트 틱 바(`[BUILD ✕ | 1..N ○]`)가 일관된 구조를 유지한다.

### 3. 빌드 진행 이벤트 IPC 계약 및 격리 불변식
- `WorkspaceBridgeApi.buildVerify`는 선택적 `options`로 `verifyRunId`를 받을 수 있으며, `onBuildVerifyProgress` 구독 채널을 통해 `VerifyBuildProgressEvent`(`{ verifyRunId, stageId, phase }`)를 전달한다.
- 메인 프로세스 빌드 엔진과 네이티브 툴체인 어댑터는 선택적 `onProgress` 콜백을 통해 `makefile` → `compile` → `link` 순서로 단계 이벤트를 발행한다.
- **격리 불변식**: 사용자가 누른 활성 `Verify`만 `verifyRunId`를 전달하며, 렌더러는 현재 활성 `verifyRunId`와 일치하는 이벤트만 수락한다. `PASS` 이후 백그라운드에서 실행되는 누적 회귀 재검증(`recheckCh1Stages`~`recheckCh4Stages`)은 `verifyRunId`를 전달하지 않으므로 진행 이벤트를 발행하지 않는다.

### 4. 시나리오별 스냅샷 체크포인트 및 실패 요약 캡처
- **Ch 0~2 및 `b3` (C 검증 하네스)**: 검증용 `crt0`에 시나리오 통과 체크포인트 `ecall`(`VERIFY_SYSCALL_SCENARIO_PASS`)을 추가하고, 각 시나리오 검증 블록 통과 직후 호출한다. `VerificationRunner`는 이 `ecall` 수신 시 해당 시나리오 ID의 `SimulationSnapshot`을 기록한다.
  - **불변식**: `b3` 스테이지의 사이클 예산 측정 구간(`end_cyc - start_cyc`) 바깥에서만 체크포인트를 호출하여 타이밍·사이클 검증에 0 사이클 영향을 보장한다.
- **Ch 3~5 (`PhysicalPinVerifier`)**: 각 시나리오의 모든 `steps`가 통과한 직후 해당 시나리오의 `SimulationSnapshot`을 기록한다.
- **실패 귀속 및 요약**:
  - 명시적 실패(`ebreak_fail`, 핀 관측 불일치)뿐만 아니라 실행 중 `HardFault`나 `timeout` 발생 시에도, 이미 체크포인트를 통과한 이전 시나리오들은 `'passed'`(캡처된 스냅샷 유지)로 보존하고 멈춘 시나리오를 `'failed'`로 기록한다.
  - 실패한 시나리오의 `failureSummary`에는 기대값/실제값, 핀 불일치 내용, `HardFault` 사유, 또는 타임아웃 안내 중 핵심 1줄 요약을 담는다.

### 5. 적응형 스텝 연출 및 타이머 수명주기 불변식
- 시나리오당 연출 간격: `computeVerifyScenarioStepDelayMs(totalScenarios)`는 `clamp(round(1050 / max(1, totalScenarios)), 80, 200)` ms를 반환한다(2개~14개 시나리오 기준 총 약 `0.4~1.1초`).
- `PASS` 완료 후 `VerifyClearModal` 오픈 전 시각 확인 딜레이는 `350ms`(`VERIFY_CLEAR_MODAL_DELAY_MS`)로 고정한다.
- **취소 불변식**: 실행 시퀀스 토큰(`verifyRunSeqRef`)과 예약 타이머 목록을 관리하여, 스테이지 전환, 세션 리셋, 홈 화면 복귀, 세이브 전환, 새로운 `Verify` 재실행, 컴포넌트 언마운트 시 모든 예약 타이머를 즉시 정리하고 이전 실행의 콜백이 새 상태를 오염시키지 않도록 보장한다.
- `PASS` 시 스테이지 클리어 영속화(`stageProgress`, 마일스톤 스냅샷) 및 백그라운드 누적 회귀 재검증은 시나리오 재생 완료 시점(모달 딜레이 이전)에 즉시 커밋한다.

### 6. UI 용어 사전 동기화
- `docs/ui-glossary.md`의 테스트베드 컨트롤 바, `VerifyFeedbackCard`, Verify 수명주기 항목을 새 UI 라벨·상태·인터랙션에 맞춰 함께 갱신한다.

## Testing Decisions (테스트 결정사항)

- **검증 기준**: 내부 구현 세부사항이나 CSS 클래스 구조가 아니라, 플레이어에게 보이는 카드 열림/닫힘, 틱 바·빌드 상태·시나리오 상태 전환, 실패 요약, 실시간 PCB/LED/클럭 스냅샷 반영, 클리어 모달 타이밍, 그리고 회귀/취소 안전성을 공개 인터페이스에서 검증한다.
- **사전 합의된 테스트 심 (Pre-agreed Test Seams)**:
  1. **`WorkbenchShell` + `WorkspaceBridgeApi` 통합 심**: Catches `Verify` 클릭 직후 카드 오픈, 빌드 진행 IPC(`verifyRunId` 필터링), 시나리오별 스냅샷 반영(`TestbedPcbBoard`·LED·클럭), `PASS` 후 `350ms` 뒤 `VerifyClearModal` 오픈, 스테이지 전환·리셋 시 타이머 취소 및 백그라운드 회귀 격리 / Misses 실제 Electron 브라우저 창 IPC 레이아웃 클리핑 및 CSS 시각 스타일링.
  2. **`BuildEngine.buildVerify` & `VerificationRunner.runStage` 코어 심**: Catches 빌드 단계 콜백 순서(`makefile` → `compile` → `link`), Ch 0~2 C 하네스 `ecall` 체크포인트 및 Ch 3~5 `PhysicalPinVerifier`의 시나리오별 스냅샷·`failureSummary` 캡처, `HardFault`/`timeout` 시 부분 통과 보존, `b3` 사이클 예산 무영향 / Misses 렌더러 타이머 연출 및 DOM 스크롤 동작.
  3. **`verifyFeedbackModel` 순수 상태 머신 & 페이싱 심**: Catches 단계별 상태 전이(`building` → `testing` → `done`), `computeVerifyScenarioStepDelayMs` 경계값, 빌드 라벨 포맷팅, `BUILD ERROR` 시 대기 시나리오 보존 및 `stale`/`dismiss`/`regression` 수명주기 불변식 / Misses 실제 비동기 IPC·타이머 스케줄링 연동.
- **참고할 기존 테스트 패턴 (Prior art)**:
  - `verifyFeedbackModel` 단위 테스트 패턴 (`tests/renderer/` 내 기존 모델 테스트)
  - `TestbedStage` 인라인 카드 테스트 및 `WorkbenchShell` 실시간 컴파일러 브리지(`InMemoryStorage` + `NativeCompilerToolchain`) 기반 통합 테스트 패턴
  - `BuildEngine`, `PhysicalPinVerification`, 전 22개 스테이지 골든 펌웨어 회귀 테스트 패턴

## Out of Scope (범위 제외 사항)

- `Verify` 실행 전부터 상시 노출되는 미니 틱 바 또는 전체 시나리오 목록 (안 B / 안 C)
- 사용자가 `Verify` 연출 속도를 직접 조절하는 슬라이더 UI
- 완료된 시나리오 블록을 클릭해 과거 시나리오 시점의 스냅샷을 대화형으로 되감기/탐색하는 기능 (현재 `OscilloscopePanel`의 스냅샷 커서로 관찰 가능)
- 효과음(오디오 피드백) 추가

## Further Notes (기타 참고사항)

- `uiObserver`(`tests/playtest/`) 호환성을 위해 `VerifyFeedbackCard` 상태 배지에 `.cc-verify-status` 클래스를 함께 유지/부여하여 블라인드 AI 플레이테스트 관측에서도 현재 진행/결과 상태를 정확히 읽을 수 있도록 한다.
- `b3` 스테이지의 사이클 예산 측정(`<= 30,000 cyc`)은 성능/결정성 계약이 엄격하므로, 체크포인트 `ecall`은 반드시 측정 종료(`end_cyc`) 이후에 호출되어야 한다.
- 백그라운드 누적 회귀 재검증은 무음·비연출로 유지하여 `Verify` 완료 직후 성능 저하나 UI 깜빡임을 유발하지 않는다.
