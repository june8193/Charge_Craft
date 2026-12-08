# 03 — 전 24개 스테이지 전용 인트로 콘텐츠 완성 및 UI 용어 사전 갱신

**Spec:** [spec.md](../spec.md)

**What to build:** `1-1` ~ `ch5-cert` 24개 전 스테이지(보너스 `b1`~`b3`, `Chapter Certification` `ch1-cert`~`ch5-cert` 포함)에 `Briefing` 본문과 문구 중복을 최소화한 전용 `intro`(`headline`, `oneLiner`, `bullets` 3줄, `goal`) 데이터를 완성하고, 전수 무결성 테스트 및 UI 용어 사전(`docs/ui-glossary.md`) 최신화를 완료한다.

**Blocked by:** 01-stage-intro-schema-and-dialog-model, 02-workbench-stage-entry-integration

**Status:** ready-for-agent

- [ ] `0-1`을 제외한 24개 모든 플레이 가능 스테이지(`1-1` ~ `ch5-cert`)에 `intro`(`headline`, `oneLiner`, `bullets` 3개, `goal`) 데이터를 작성한다.
- [ ] 각 스테이지의 `intro` 문구가 `GLOSSARY.md` 도메인 용어를 준수하고 왼쪽 `Briefing` 본문을 단순 복붙하지 않은 간결한 요약으로 구성된다.
- [ ] 전수 무결성 테스트가 24개 전 스테이지의 `intro` 존재, 비어 있지 않음, 3개 bullet 규칙을 검증하고 통과한다.
- [ ] `docs/ui-glossary.md`에 `스테이지 목표 다이얼로그 (StageGoalDialog)` 컴포넌트 및 인터랙션 상태 항목을 추가해 최신화한다.
