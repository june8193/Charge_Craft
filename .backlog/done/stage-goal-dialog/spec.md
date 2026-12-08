# Spec: 스테이지 진입 목표 설명 다이얼로그 (StageGoalDialog)

## Problem Statement (문제 정의)

현재 Charge Craft에서 Stage `0-1`은 진입 시 중앙 웰컴 오리엔테이션 카드(`SpotlightOverlay`)로 실습실 구조와 첫 목표를 직관적으로 안내한다. 반면 `1-1`부터 `ch5-cert`까지 나머지 24개 스테이지(보너스 및 `Chapter Certification` 포함)는 스테이지에 진입할 때 왼쪽 사이드바가 `Briefing`으로 전환될 뿐 중앙 목표 안내가 표시되지 않아, 플레이어가 스테이지 전환 직후 핵심 목표와 작업 방향을 즉시 파악하기 어렵다.

## Solution (해결 방안)

인터랙티브 프로토타입(`stage_goal_dialog_prototypes.html`)에서 확정된 **안 C (스테이지별 전용 짧은 인트로 다이얼로그)**를 `1-1` ~ `ch5-cert` 전 스테이지(보너스 `b1`~`b3`, `Chapter Certification` `ch1-cert`~`ch5-cert` 포함)에 도입한다.

1. **Stage `0-1` 유지**: `0-1`은 기존 `SpotlightOverlay` 웰컴 오리엔테이션 카드와 7단계 스포트라이트 투어를 그대로 유지하고, 새 목표 설명 다이얼로그는 띄우지 않는다.
2. **스테이지 진입 시마다 표시**: `1-1` ~ `ch5-cert` 스테이지에 진입할 때마다(이미 클리어한 스테이지 재진입 포함) 화면 중앙에 `StageGoalDialog`를 표시한다. 단, 같은 스테이지에서 `Build Pipeline`이나 `Tech Tree & Cert`를 확인한 뒤 `Lab & Code`로 단순 복귀할 때는 다시 띄우지 않는다.
3. **전용 짧은 인트로 구성**: 왼쪽 `Briefing` 본문을 그대로 복제하지 않고, 스테이지별 전용 짧은 인트로(`headline`, `oneLiner`, 핵심 포인트 `bullets` 3줄, `goal` 강조 콜아웃)와 단일 기본 액션 버튼(`미션 시작하기 →` / 클리어 시 `확인`)을 제공해 몇 초 만에 목표를 파악하고 바로 코딩에 진입할 수 있게 한다.

## User Stories (사용자 스토리)

1. As a player, I want a concise centered stage goal dialog to appear whenever I enter any stage from `1-1` through `ch5-cert` (including bonus and `Chapter Certification` stages), so that I immediately grasp the stage's core objective before coding.
2. As a player, I want Stage `0-1` to keep its existing `SpotlightOverlay` orientation card and 7-step walkthrough without showing a duplicate goal dialog, so that onboarding remains cohesive.
3. As a player, I want the stage goal dialog to appear even when re-entering an already cleared stage (with a `CLEARED` badge and `확인` button), so that I can quickly refresh my memory of that stage's objective when revisiting or debugging regressions.
4. As a player, I want the dialog to show a concise stage-specific intro (headline, one-liner, 3 key bullet points, and a highlighted goal callout) rather than duplicating the full left `Briefing` text, so that I can scan it in seconds.
5. As a player, I want to dismiss the dialog cleanly via the single primary button (`미션 시작하기 →` / `확인`), `×` button, backdrop click, or `Escape` key, so that I can jump straight into editing without extra friction.
6. As a player, I want returning to `Lab & Code` from `Build Pipeline` or `Tech Tree & Cert` on the same active stage not to re-open the dialog, so that mode switching mid-work is never interrupted.

## Implementation Decisions (구현 결정사항)

- **프로토타입 확정 데이터·상태 형태** (`stage_goal_dialog_prototypes.html` 기준):
  ```ts
  interface StageIntroMeta {
    headline: string;
    oneLiner: string;
    bullets: readonly [string, string, string] | readonly string[];
    goal: string;
  }

  interface StageGoalDialogState {
    stageId: string | null;
    isOpen: boolean;
  }
  ```
- **적용 범위**: `0-1`을 제외한 `1-1` ~ `ch5-cert` 24개 스테이지 전체(일반 스테이지, 보너스 `b1`~`b3`, `Chapter Certification` `ch1-cert`~`ch5-cert`).
- **표시 트리거 및 수명주기**:
  - 스테이지 진입 액션(테크 트리 노드 열기/더블클릭, `VerifyClearModal`·인라인 결과 카드·회귀 경고 배너의 스테이지 이동) 호출 시마다 `isOpen = true`로 전환한다(이미 클리어된 스테이지 포함, 세이브 스키마 변경 없음).
  - `0-1` 진입 시에는 열지 않는다.
  - `activeMode !== 'lab'` 상태에서는 다이얼로그를 렌더링하지 않는다.
  - `Lab & Code` ↔ `Build Pipeline` / `Tech Tree & Cert` 단순 모드 왕복(같은 스테이지 유지) 시에는 재오픈하지 않는다.
  - `activeMode !== 'lab'` 전환, 세이브 전환, 홈 화면 복귀 시 열려 있던 다이얼로그는 닫히며, `VerifyClearModal`이 열려 있을 때 충돌하지 않도록 처리한다.
- **상단 배지 규칙**:
  - 일반 스테이지: `Stage {id} · CH {N}`
  - 보너스 스테이지(`b1`~`b3`): `Stage {id} · BONUS`
  - 인증 스테이지(`ch1-cert`~`ch5-cert`): `Stage {id} · CERT`
  - 클리어된 스테이지 재진입 시 `CLEARED` 배지 추가
- **액션 및 닫기 규칙**:
  - 하단 액션 버튼은 단일 기본 버튼만 배치한다(미클리어: `미션 시작하기 →`, 클리어 재진입: `확인`).
  - 닫기 경로 4종(기본 버튼 클릭, 우측 상단 `×` 버튼, 백드롭 클릭, `Escape` 키)을 지원한다.
  - 닫은 뒤 수동 재열람 버튼은 두지 않는다(상세 내용은 왼쪽 `Briefing` 패널에서 확인).
- **UI 용어 사전 동기화**:
  - 구현 완료 시 UI 용어 사전에 `스테이지 목표 다이얼로그 (StageGoalDialog)` 및 관련 인터랙션 상태를 최신화한다.

## Testing Decisions (테스트 결정사항)

- **검증 기준**: 내부 구현 세부사항이 아니라 공개 인터페이스 상태 전이 및 사용자 관점의 DOM·키보드·스테이지 진입 워크플로우를 검증한다.
- **사전 합의된 테스트 심(Pre-agreed Seams)**:
  1. **커리큘럼 인트로 데이터 & `StageGoalDialog` 순수 모델·컴포넌트 공개 인터페이스**:
     - Catches: `1-1`~`ch5-cert` 24개 스테이지 `intro` 필수 필드 누락·빈 값 회귀, `0-1` 제외 판정 오류, 일반/보너스/인증/클리어 상태별 배지·버튼 라벨 분기 오류, 닫기(`×`/백드롭/`Esc`/기본 버튼) 및 모드 전환 상태 전이 오류.
     - Misses: `WorkbenchShell` 전체 워크플로우 통합, 실제 Electron 네이티브 창 동작 및 픽셀 단위 CSS 렌더링.
  2. **`WorkbenchShell` 통합 스테이지 진입 워크플로우 테스트 심** (`WorkbenchShell` + `InMemoryStorage` 브리지, Testing Library + jsdom):
     - Catches: 테크 트리 선택 및 `Verify` 완료 후 다음 스테이지 이동 시 `StageGoalDialog` 자동 노출(클리어 재진입 포함), `0-1` 진입 시 `SpotlightOverlay` 유지 및 `StageGoalDialog` 미노출, `Build Pipeline`/`Tech Tree` 단순 복귀 시 재오픈 방지, 닫기 후 편집 흐름 복귀.
     - Misses: 실제 브라우저 픽셀 레이아웃·애니메이션 및 Electron 네이티브 창 동작.
- **참고할 기존 테스트 패턴(Prior art)**: 기존 `VerifyClearModal` / `VerifyFeedbackModel` / `VerifyFeedbackWorkflow` 및 `SpotlightWalkthrough` 테스트 패턴.

## Out of Scope (범위 제외 사항)

- Stage `0-1` `SpotlightOverlay` 웰컴 카드 및 7단계 투어 개편
- 세이브 파일 스키마(`SaveManifestV4` / `StageProgressEntry`)에 `introSeen` 등 영속 플래그 추가
- 다이얼로그 내 `관련 매뉴얼 열기` 보조 버튼 및 닫은 뒤 수동 재열람 버튼 추가
- 왼쪽 `MissionBriefingPanel` 콘텐츠 구조 변경

## Further Notes (기타 참고사항)

- 도메인 어휘(`Testbed`, `Virtual MCU`, `Firmware Module`, `Abstraction Ladder`, `Verification Scenario`, `Chapter Certification`, `Build Pipeline`, `Reference Manual`)는 `GLOSSARY.md`를 준수한다.
- 구현은 `GEMINI.md`의 TDD(Red-Green-Refactor) 원칙을 따른다.
