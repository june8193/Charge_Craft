# Spec: 단일 Curriculum 카탈로그 통합 및 검증 러너 심화

## Problem Statement (문제 정의)

`Charge Craft`가 Ch 8(`40` 스테이지, `B1~B5`)까지 확장되면서 커리큘럼 메타데이터와 `Verification Scenario` 실행 엔진에 심각한 분산·드리프트가 누적되어 있다:

1. **스테이지 메타데이터 6중 분산 및 드리프트**: 40개 스테이지 ID와 챕터·보너스·인증·테크 트리 슬롯·오버레이 티어·종결 스테이지 정보가 `stagePolicyCatalog`, `CurriculumRegistry`, `curriculumData`, `techTreeLayout`, `VerificationRunner`, `systemOverlay`, `verifyFeedbackModel`에 중복 선언되어 있다. 이미 `isBonusStageId`가 `b1..b5`를 하드코딩하고, 챕터 누적 회귀 상수/래퍼가 Ch 5/Ch 4에서 멈춰 Ch 6~8이 누락되었으며, 다음 스테이지 추천이 종결 인증 ID를 하드코딩하는 등 실제 드리프트가 발생했다.
2. **스테이지 데이터와 `Reference Manual` 본문 결합**: 거대한 단일 데이터 모듈에 스테이지 구조 정의와 모든 `Reference Manual` 기술 문서 본문이 함께 들어 있어 어느 한쪽을 고쳐도 전체가 함께 흔들린다.
3. **Verification Scenario 데이터와 검증 엔진 혼재**: 가장 수정이 잦은 물리 핀 검증기(약 3,893줄) 안에 3,000줄 이상의 Ch 3~8 시나리오 데이터와 700줄의 실행 엔진이 뒤섞여 있고, Ch 0~2 하네스 검증기와 Ch 3+ 물리 검증기가 HardFault `BuildDiagnostic` 조립·16진수 포맷·결과 매핑을 중복 구현하며 240줄 평탄 관측 사다리가 유지보수 부담을 키운다.

## Solution (해결 방안)

`CurriculumRegistry` 뒤에 단일 선언형 **Stage/Chapter 카탈로그**를 세워 모든 정책·레이아웃·회귀·오버레이·다음 스테이지 추천을 파생시키고 `Reference Manual` 본문을 분리한다. 동시에 챕터별 `Verification Scenario` 데이터를 검증 엔진에서 떼어 내고, Ch 0~2 하네스와 Ch 3+ 물리 타임라인을 단일 깊은 `VerificationRunner` 모듈 내부 심으로 통합한다.

1. **단일 선언형 Stage/Chapter 카탈로그 + `Reference Manual` 분리**: 40개 스테이지의 정책, 오버레이 티어, 테크 트리 선행/슬롯, 보너스·인증·종결 메타데이터, 기능 해금 마일스톤을 한 곳에서 선언하고, 중복 ID 세트·하드코딩·`hasV2gExiStage` 우회 체크를 삭제한다.
2. **동적 챕터 회귀 도출 및 공통 HardFault 빌더**: `CurriculumRegistry`에서 Ch 1~8 전 챕터의 누적 회귀 대상을 동적 계산하고 얕은 `recheckCh1..Ch4Stages` 래퍼를 제거하며, 양 검증 계층의 HardFault/실패 결과 조립을 하나로 통합한다.
3. **챕터별 `Verification Scenario` 카탈로그 분리**: Ch 0~2 및 Ch 3~8의 선언형 시나리오 데이터를 검증 엔진에서 분리해 챕터 단위 카탈로그로 옮긴다.
4. **단일 깊은 `VerificationRunner` 심화**: 내부 심으로 하네스 실행기와 물리 타임라인 실행기를 분리하고 240줄 평탄 관측 사다리를 서브시스템별 매처로 정돈한다.

## User Stories (사용자 스토리)

1. As a 신규 스테이지나 `Chapter Certification`을 추가하는 개발자/에이전트, I want 스테이지 메타데이터를 단일 카탈로그 한 곳에만 등록하면 테크 트리·`Build Pipeline` 오버레이·회귀 그룹·다음 스테이지 추천이 자동 반영되길 원한다, so that 6~7개 파일 수동 동기화와 누락 드리프트를 피할 수 있다.
2. As a `Verification Scenario` 수치를 조정하는 콘텐츠 작성자, I want 챕터별 시나리오 카탈로그만 수정하고 검증 엔진이나 다른 챕터 데이터를 건드리지 않길 원한다, so that 변경 범위가 국소화되고 안전한 검토가 가능하다.
3. As a Ch 6~8을 플레이하는 플레이어, I want 챕터 누적 회귀와 HardFault 진단 형식이 Ch 1~5와 동일한 일관된 규칙으로 동작하길 원한다, so that 어느 챕터에서든 예측 가능한 검증·회귀 피드백을 받을 수 있다.
4. As a `Reference Manual` 문서를 수정하는 작성자, I want 스테이지 정책·커리큘럼 그래프와 분리된 매뉴얼 데이터 모듈만 편집하길 원한다, so that 문서 편집이 코드/정책 리뷰를 오염시키지 않는다.

## Implementation Decisions (구현 결정사항)

- **2단계 채점 심 및 EVCC 캠페인 구조 불변식 (`ADR-0002`, `ADR-0011`)**:
  - Ch 0~2 규격 헤더(`.h`) 계약 하네스 채점과 Ch 3+ 물리 핀·파형 시나리오 채점이라는 2단계 심 자체는 그대로 유지한다.
  - 기존 40개 스테이지(`0-1 ~ ch8-cert`, `B1~B5`)의 통과 조건·시나리오 수치·`Reference Manual` 문구는 일체 변경하지 않는다(콘텐츠 무변경 리팩토링).
- **단일 카탈로그 파생 불변식**:
  - `ACTIVE_PLAYABLE_STAGES`, `KNOWN_NODE_SLOTS`, `isBonusStageId` 하드코딩, `CH1..CH5_GENERAL_STAGE_IDS`, `recheckCh1..Ch4Stages`, `hasV2gExiStage` 우회 랭크 체크, `ch5-cert/ch8-cert` 종결 하드코딩을 모두 제거하고 단일 `CurriculumRegistry` 인터페이스에서 파생시킨다.
  - `systemOverlay`의 `<v2g_exi.h>` 포함 여부도 별도 랭크 체크가 아닌 통합된 오버레이 티어 정책으로 결정한다.
- **시나리오 데이터 ↔ 엔진 분리**:
  - Ch 0~2와 Ch 3~8의 선언형 `Verification Scenario` 데이터를 챕터별 카탈로그 모듈로 분리하고, 실행 엔진은 스테이지 ID 기반 조회 인터페이스만 의존한다.
  - 공통 HardFault `BuildDiagnostic` 조립, 16진수 포맷, 실패 결과 매핑은 단일 헬퍼에 집중시킨다.

## Testing Decisions (테스트 결정사항)

- **검증 기준**: 내부 파일 분할 개수나 상수 이름이 아니라, 40개 스테이지 메타데이터/레이아웃/오버레이/추천의 일관성과 40개 스테이지 골든 회귀 통과 여부를 TDD(`Red → Green → Refactor`)로 검증한다.
- **사전 합의된 테스트 심 (Pre-agreed Test Seams — 사용자 승인 완료)**:
  1. **커리큘럼 레지스트리 · 정책 · 테크 트리 공개 심 (`CurriculumRegistry` + `TechTreeLayout` + `SystemOverlay` + `VerifyFeedbackModel`)**:
     - *Catches*: 40개 스테이지 순서·보너스/인증 분류·테크 트리 좌표·오버레이 티어·다음 스테이지 추천 간 불일치 및 누락.
     - *Misses*: 실제 C 펌웨어 컴파일·시뮬레이션 채점 결과.
  2. **통합 검증 러너 & 전 스테이지 골든 회귀 심 (`VerificationRunner` + 40스테이지 골든 회귀)**:
     - *Catches*: Ch 0~2 하네스 및 Ch 3~8 물리 시나리오 판정 회귀, Ch 6~8 포함 챕터 누적 회귀 누락, HardFault 진단 형식 불일치, 서브시스템 관측 매처 오판.
     - *Misses*: UI 피드백 카드/모달 표시 스타일.
- **참고할 기존 테스트 패턴 (Prior Art)**: 커리큘럼 레지스트리, 스테이지 정책 카탈로그, 테크 트리 레이아웃, 시스템 오버레이, 검증 러너, 물리 핀 검증, 전체 스테이지 골든 회귀, `Verify` 피드백 모델 테스트.

## Out of Scope (범위 제외 사항)

- 신규 챕터/스테이지 추가 및 기존 스테이지 순서 변경
- `Verification Scenario` 판정 수치 또는 `Reference Manual` 본문 문구 수정 (콘텐츠 변경이 없으므로 블라인드 플레이테스트 재실행 불요)
- `Testbed` 자극 패치 및 `Testbed Plant` 분리 (`sim-stimulus-telemetry-and-plant-seam`에서 수행)

## Further Notes (기타 참고사항)

- 본 피처 완료 후 중복 카탈로그 검증에만 매달려 있던 잉여 테스트는 통합된 공개 심 테스트로 정리한다(Replace, don't layer).
