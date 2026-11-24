# 05 — 마일스톤 스냅샷 Diff·복원, 스키마 업캐스터 & .zip 백업

**Spec:** [spec.md](../spec.md)

**What to build:** 영속화 레이어를 `schemaVersion: 2`로 확장해 순차 스키마 업캐스터(`v1 -> v2`), `verifiedScenarioRev` 기반 비차단 `needs_reverify` 마이그레이션, `Chapter Certification` 자동 마일스톤 스냅샷 저장 및 Diff 비교·복원 UI, 표준 `.zip` 아카이브(`include/`, `src/`, `Makefile`, `.chargecraft/save.json`) 내보내기/가져오기를 E2E 구현한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] `SaveEnvelope` v1 데이터를 손실 없이 v2로 변환하는 순수 함수 기반 순차 스키마 업캐스터를 구현한다
- [ ] 스테이지의 현재 `scenarioRev`가 저장된 `verifiedScenarioRev`보다 높을 때 기존 해금·클리어 이력을 유지한 채 `needs_reverify` 배지로 전환하는 비차단 패치 마이그레이션을 구현한다
- [ ] `Chapter Certification`(`ch1-cert`~`ch5-cert`) 통과 시 플레이어 소스를 읽기 전용 마일스톤 스냅샷으로 자동 보존하고, UI에서 현재 코드와의 라인 Diff 열람 및 선택적 복원을 지원한다
- [ ] 압축 해제 시 `include/`, `src/`, `Makefile` 디렉터리 구조와 `.chargecraft/save.json` 메타데이터를 보존하는 표준 `.zip` 백업 내보내기 및 가져오기(복원) 기능을 구현한다
