# 03 — 샌드박스 E2E 연동 검증 및 UI 용어 사전 최신화

**Spec:** [spec.md](../spec.md)

**What to build:** 실제 C 펌웨어 빌드·실행 통합 심(`WorkbenchShell` + `Sandbox Run`)을 통해 그래픽 보드·기존 4개 카드·보드 위 `AUX SW` 클릭 → `CONTACTOR COIL` 록스텝 동기화를 검증하고, `docs/ui-glossary.md`에 새로 추가된 테스트베드 그래픽 보드 용어·컴포넌트·인터랙션 상태를 최신화한다.

**Blocked by:** 02-sim-state-sync-and-board-interactions

**Status:** ready-for-agent

- [ ] `WorkbenchShell` 통합 심에서 실제 C 펌웨어(`GPIO_DIR`, `GPIO_BSRR`, `GPIO_IN`)를 빌드하고 `Sandbox Run` 실행 시, 그래픽 보드의 `STATUS LED (Pin 1)` 구동, `AUX SW (Pin 8)` 직접 클릭 시 `CONTACTOR COIL (Pin 0)` 록스텝 개폐, `Pause`/`Reset` 연동이 기존 4개 카드와 일치함을 E2E 테스트로 검증한다.
- [ ] `docs/ui-glossary.md`에 테스트베드 그래픽 보드 대표 용어, 코드 매핑, Hi-Z·보드 `AUX SW` 직접 클릭 등 인터랙션 상태가 반영되었는지 확인한다.
- [ ] 전체 단위 테스트 및 타입체크(`npm run typecheck`, `npm test`)가 모두 통과함을 확인한다.
