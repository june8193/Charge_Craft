# 07 — 점진적 골든 시드 분리 및 전체 블라인드 플레이테스트 검증

**Spec:** [spec.md](../spec.md)

**What to build:** 챕터 단위로 묶여 있는 골든 펌웨어 시드를 스테이지별 점진적 시드로 분리하여 `--seed-stage <id>`로 어느 중간 스테이지에 진입하더라도 해당 스테이지가 아직 해결되지 않은 정상 진입 상태로 시작되도록 보장하고, 전체 타입체크·테스트 스위트 및 `playtest-charge-craft` 블라인드 플레이테스트로 모든 개선 사항을 최종 검증한다.

**Blocked by:** 01-ch1-overlay-regression-fix, 02-ch3-stage31-and-b2-integrity, 03-verification-scenario-gaps, 04-reference-manual-mermaid-and-hints, 05-curriculum-copy-unlock-and-quicklink, 06-overlay-and-spotlight-layout-fixes

**Status:** ready-for-agent

- [ ] `1-3`, `1-5`, `2-4`, `3-3`, `4-2`, `4-3`, `ch5-cert` 등 모든 중간 스테이지가 직전 스테이지까지만 완료된 점진적 골든 시드를 보유해 `--seed-stage <id>` 진입 시 미해결 상태로 시작된다.
- [ ] `npm run typecheck`, `npm run test:all`, `npm run electron:build`가 모두 0 failures로 통과한다.
- [ ] `playtest-charge-craft` 블라인드 플레이테스트를 통해 수정 대상 스테이지 및 오버레이/스포트라이트 화면에서 인게임 자족 결함 0건, 레이아웃 이상 0건, 오답 복구 정상 동작을 확인한다.
