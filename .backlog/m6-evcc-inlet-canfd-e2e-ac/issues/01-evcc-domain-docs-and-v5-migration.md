# 01 — EVCC 도메인 문서·ADR-0011, Ch 0~2 핀 정렬 및 Save v5 업캐스터

**Spec:** [spec.md](../spec.md)

**What to build:** 도메인 용어집(`GLOSSARY.md`)에 차량 EVCC·CAN-FD·AUTOSAR E2E Profile 5 핵심 용어를 추가하고 EVCC 캠페인 전환 아키텍처 결정(`ADR-0011`)을 기록한다. `Ch 0~2`의 핀 명칭·설명(`S2_SWITCH`, `INLET_LOCK_CMD`/`FB`, `INLET_TEMP`)을 차량 EVCC 기준으로 정렬하고, 기존 `schemaVersion` v4 세이브의 `0-1 ~ ch2-cert` 진행도를 보존하면서 Ch 3+ EVCC 전환 스테이지를 `needs_reverify`로 안전 이관하는 v5 순차 업캐스터를 TDD로 완결한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] `GLOSSARY.md`에 차량 `EVCC`, `CAN-FD`, `AUTOSAR E2E Profile 5`, 인렛 잠금(`Inlet Lock`), `S2` 스위치 용어를 반영하고 `ADR-0011`에 차량 EVCC 전환 및 M6~M8 경계를 기록한다
- [ ] `Ch 0~2` 커리큘럼·`Reference Manual`·`Testbed` 기본 핀 라벨을 EVCC 기준(`Pin 0 S2_SWITCH`, `Pin 3 INLET_LOCK_CMD`, `Pin 8 INLET_LOCK_FB`, `CH3 INLET_TEMP`)으로 일관되게 정렬하며 `0-1 ~ ch2-cert` 기존 검증을 회귀 없이 유지한다
- [ ] `SaveMigration`에 `schemaVersion` v4 → v5 순차 업캐스터를 구현해 `0-1 ~ ch2-cert`(+ `B1`) 클리어 상태와 스냅샷을 보존하고, 기존 v4의 Ch 3+ 클리어 이력은 비차단 `needs_reverify`로 안전 이관한다
- [ ] `WorkspacePersistence`·`SaveMigration` 단위 테스트가 Red-Green-Refactor TDD로 통과한다
