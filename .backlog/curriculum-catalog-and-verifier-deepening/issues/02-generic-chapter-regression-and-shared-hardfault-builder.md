# 02 — 동적 챕터 회귀 도출 및 공통 HardFault 진단 빌더 통합

**Spec:** [spec.md](../spec.md)

**What to build:** `CurriculumRegistry`에서 Ch 1~8 전 챕터의 누적 회귀 대상을 동적 도출하도록 전환해 Ch 6~8 누락 드리프트를 해소하고, 얕은 `recheckCh1..Ch4Stages` 래퍼를 제거하며, Ch 0~2 하네스와 Ch 3+ 물리 검증기의 중복 HardFault `BuildDiagnostic`·16진수 포맷·실패 결과 조립을 하나로 통합한다.

**Blocked by:** 01-unify-stage-chapter-catalog-and-split-manual

**Status:** ready-for-agent

- [ ] 실패하는 테스트(Red)로 `CurriculumRegistry` 기반 챕터 회귀 대상 계산이 Ch 1~8 전 챕터(보너스 제외/포함 정책 준수)를 일관되게 반환하는지 검증한다.
- [ ] `CH1..CH5_GENERAL_STAGE_IDS` 상수와 얕은 `recheckCh1..Ch4Stages` 래퍼가 제거되고 단일 일반 챕터 회귀 함수로 통합된다.
- [ ] HardFault `BuildDiagnostic` 생성, 16진수 주소 포맷, 실패 결과 매핑이 단일 공유 빌더로 통합되어 양 검증 계층에서 동일한 포맷을 보장한다.
- [ ] 검증 러너 및 챕터 회귀 관련 테스트가 모두 통과한다.
