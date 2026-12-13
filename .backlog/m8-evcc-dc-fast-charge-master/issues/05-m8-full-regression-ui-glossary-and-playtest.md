# 05 — M8 전체 골든 회귀, ui-glossary.md 동기화 및 최종 플레이테스트

**Spec:** [spec.md](../spec.md)

**What to build:** `0-1 ~ ch8-cert`(+ `B1~B5`) 전체 EVCC 캠페인 골든 회귀 수트를 검증하고, `docs/ui-glossary.md`를 최신화한 뒤 `playtest-charge-craft` 블라인드 AI 플레이테스트 자족성 검증을 완료한다.

**Blocked by:** `04-final-evcc-master-cert-ch8-cert`

**Status:** ready-for-agent

- [ ] `npm run typecheck` 및 `npm run test:all`이 `0-1 ~ ch8-cert`(+ `B1~B5`) 전체 골든 회귀를 포함해 0 failures로 통과한다
- [ ] `docs/ui-glossary.md`에 DC HV 버스 게이지 및 DC 결함 주입 컨트롤을 최신화한다
- [ ] `npm run playtest -- start --seed-stage <id>` 진입 및 `playtest-charge-craft` 6축 평가·인게임 자족성 검증을 완료한다
