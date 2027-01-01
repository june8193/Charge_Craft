# 03 — 챕터별 `Verification Scenario` 데이터 카탈로그 분리

**Spec:** [spec.md](../spec.md)

**What to build:** 거대 검증 엔진 내부에 혼재되어 있던 Ch 0~2 하네스 시나리오 메타데이터와 약 3,000줄의 Ch 3~8 물리 핀·파형 `Verification Scenario` 정의를 챕터별 선언형 시나리오 카탈로그 모듈로 분리하고, 검증 엔진은 스테이지 ID 기반 조회를 통해 실행하도록 전환한다.

**Blocked by:** 02-generic-chapter-regression-and-shared-hardfault-builder

**Status:** ready-for-agent

- [ ] Ch 0~2와 Ch 3~8의 선언형 `Verification Scenario` 데이터가 검증 실행 엔진에서 분리되어 챕터 단위 모듈로 배치된다.
- [ ] 기존 25분기 조건문 조회 대신 스테이지 ID 기반 선언형 맵 조회를 사용한다.
- [ ] 모든 스테이지의 시나리오 ID, 입력 조건, 기대 판정 수치가 분리 전과 100% 동일하게 유지된다.
- [ ] 물리 핀 검증 및 챕터별 E2E 검증 테스트가 모두 통과한다.
