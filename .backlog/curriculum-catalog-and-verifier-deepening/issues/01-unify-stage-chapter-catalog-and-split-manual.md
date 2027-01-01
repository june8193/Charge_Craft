# 01 — 단일 스테이지·챕터 카탈로그 통합 및 `Reference Manual` 분리

**Spec:** [spec.md](../spec.md)

**What to build:** 40개 스테이지의 정책, 오버레이 티어(`<v2g_exi.h>` 포함), 테크 트리 선행/슬롯 좌표, 보너스·인증·종결 메타데이터를 `CurriculumRegistry` 뒤의 단일 선언형 카탈로그로 통합하고 `Reference Manual` 본문을 별도 모듈로 분리하며, 중복 ID 목록과 하드코딩(`b1..b5`, `hasV2gExiStage`, `ch5-cert`/`ch8-cert`)을 제거한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] 40개 스테이지와 `B1~B5`, 챕터 인증, 종결 여부가 단일 선언형 카탈로그에서 관리된다.
- [ ] `ACTIVE_PLAYABLE_STAGES`, `KNOWN_NODE_SLOTS`, `isBonusStageId` 하드코딩, `hasV2gExiStage` 우회 체크, `ch5-cert`/`ch8-cert` 종결 하드코딩이 삭제되고 모두 `CurriculumRegistry`에서 파생된다.
- [ ] `Reference Manual` 본문 데이터가 스테이지 구조/정책 카탈로그와 분리되어 독립적으로 수정 가능하다.
- [ ] 커리큘럼·정책·테크 트리·시스템 오버레이·`Verify` 피드백 모델 테스트가 모두 기존 동작 그대로 통과한다.
