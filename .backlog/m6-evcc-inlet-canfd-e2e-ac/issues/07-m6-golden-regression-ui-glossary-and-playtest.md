# 07 — M6 전체 골든 회귀, ui-glossary.md 동기화 및 블라인드 플레이테스트

**Spec:** [spec.md](../spec.md)

**What to build:** `0-1 ~ ch5-cert`(+ `B1~B4`) 전체 누적 골든 펌웨어 회귀 수트 및 `playtest --seed-stage` 진입을 전수 검증하고, 신규 UI 요소(인렛/S2 컨트롤, VCU·BMS·OBC 상태 카드, CAN-FD/E2E 모니터 탭)를 `docs/ui-glossary.md`에 동기화한 뒤 `playtest-charge-craft` 블라인드 AI 플레이테스트 자족성 검증을 완료한다.

**Blocked by:** `06-ch5-evcc-safety-ac-integration-and-ch5-cert`

**Status:** ready-for-agent

- [ ] `npm run typecheck` 및 `npm run test:all`이 `0-1 ~ ch5-cert`(+ `B1~B4`) 전체 골든 펌웨어 회귀를 포함해 0 failures로 통과한다
- [ ] `docs/ui-glossary.md`에 신규/변경된 UI 컴포넌트·라벨·상태(`Testbed` 인렛/S2/ECU 상태·E2E 결함 주입기, `DiagnosticsDrawer` **CAN-FD / E2E 모니터 탭**)를 누락 없이 최신화한다
- [ ] `npm run playtest -- start --seed-stage <id>`로 신규·개정 스테이지 진입을 확인하고 `playtest-charge-craft` 스킬을 통해 6축 평가 및 인게임 자족(Zero-Outside-Knowledge) 감사 통과를 확인한다
