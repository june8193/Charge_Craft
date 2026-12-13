# 스테이지 코드베이스 연결 체크리스트 (`STAGE-WIRING.md`)

`design-charge-craft-content` 3단계(TDD 구현) 및 `/to-spec-tickets` 티켓 분할 시 누락을 방지하기 위한 코드베이스 결합 지점 목록이다.

---

## 1. 정책 & 테크트리 토폴로지

- **`src/core/curriculum/stagePolicyCatalog.ts`**:
  - `STAGE_POLICY_LIST`에 신규 스테이지 정책을 선언하고, 계측기·빌드 해금 시점이 추가되면 `StageCapabilities` 및 `getStageCapabilities()`를 갱신한다.
  - 스테이지 속성 판별은 `stagePolicyCatalog.ts`의 명시적 메타데이터 필드로만 선언한다.
- **`src/core/curriculum/CurriculumRegistry.ts`**:
  - `ACTIVE_PLAYABLE_STAGES`에 신규 스테이지 ID를 등록한다.
- **`src/core/curriculum/techTreeLayout.ts`**:
  - `KNOWN_NODE_SLOTS`에 `{ row, lane }` 좌표를 등록하고, 선택 보너스(`⭐ B*`)는 `isBonusStageId()`에 함께 반영한다.

---

## 2. 인게임 자족(Zero-Outside-Knowledge) 문서 세트

- **`src/core/curriculum/curriculumData.ts`**:
  - `STAGE_DEFINITIONS`: `intro`, `briefing`, `checklist`, `defaultManualSectionId`, 개념·포인터·의사코드 단계로 유도하는 무패널티 3단계 `hints`를 작성한다.
  - `TECH_TREE_CHAPTERS`: 챕터 메타데이터와 선행 의존성(`requires`, `unlockMilestone`)을 등록한다.
  - `MANUAL_SECTIONS`: `unlockedFromStage`를 지정하고, 레지스터 비트필드 또는 표준 패킷 바이트 오프셋·엔디안 표, 상태 전이 Mermaid 다이어그램, 최소 예제를 수록한다.
- **`src/core/curriculum/conceptGlossaryData.ts`**:
  - 초견 학습자가 마주칠 신규 표준 약어·임베디드 용어를 등록하고 `relatedManualSectionId`로 연결한다.

---

## 3. 시뮬레이션·검증 & 시스템 오버레이

- **가상 MCU / 통신 버스 확장** (신규 MMIO나 버스가 필요한 경우):
  - `src/core/simulation/MemoryMap.ts`: 베이스 주소·오프셋·비트 마스크 상수 정의.
  - `src/core/simulation/Peripherals.ts` 및 `src/core/simulation/EvseTestbedModel.ts` (또는 신규 버스 모델): 결정론적 Lockstep 동작 구현.
  - `src/core/starter/systemOverlay.ts`: `SKILL.md` 불변식 4(자율 모듈 설계) 경계에 따라 `<mcu.h>` 구조체 포인터 및 실무 자동생성 코덱만 읽기 전용으로 마운트한다.
- **검증 시나리오 & 진단 딥링크**:
  - `src/core/simulation/PhysicalPinVerifier.ts` 및 `src/core/simulation/VerificationRunner.ts`: 정상 시나리오 + 경계·결함 시나리오를 등록하고, 실패 진단마다 정확한 `manualSectionId` 딥링크를 연결한다.

---

## 4. 세이브 호환성 & 플레이테스트 시드 불변식

- **세이브 마이그레이션 vs 시나리오 리비전**:
  - 기존 스테이지 번호가 이동·재정렬되면 `src/core/persistence/SaveMigration.ts`에 `schemaVersion` 순차 업캐스터를 추가한다.
  - 기존 스테이지의 검증 시나리오만 강화·개정된 경우 `StageDefinition.scenarioRev`를 증가시켜 기존 클리어 상태를 `needs_reverify`로 전환한다.
- **골든 펌웨어 시드 & 전체 회귀**:
  - `tests/fixtures/goldenStageFixtures.ts`에 신규 스테이지의 누적 골든 펌웨어를 등록한다.
  - `tests/fixtures/stageSeedBuilder.ts`를 통한 `npm run playtest -- start --seed-stage <id>` 진입과 `tests/core/*GoldenRegression.test.ts` 전 스테이지 통과를 보장한다.
