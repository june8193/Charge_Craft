# 04 — 적응형 시나리오 순차 재생, 실시간 보드 연동 및 UI 용어 사전 동기화

**Spec:** [spec.md](../spec.md)

**What to build:** `WorkbenchShell`에서 워커의 `VerificationResult` 수신 후 실행된 시나리오들을 `computeVerifyScenarioStepDelayMs` 간격(`80~200ms/항목`, 총 `~0.4~1.1초`)으로 순차 재생하며 상단 틱 바, 자동 스크롤 체크리스트, 그리고 각 시나리오의 실제 `SimulationSnapshot`으로 아래 `TestbedPcbBoard`, 2×2 LED·입출력 카드, 전압 및 클럭 표시부를 실시간 갱신한다. `PASS` 시 마지막 시나리오가 초록색으로 점등된 뒤 `350ms`(`VERIFY_CLEAR_MODAL_DELAY_MS`) 후에 `VerifyClearModal`을 열고(스테이지 클리어 저장 및 백그라운드 누적 회귀 재검증은 재생 완료 즉시 수행), 스테이지 전환·리셋·홈 복귀·세이브 전환·재Verify·언마운트 시 예약된 모든 재생 타이머를 안전하게 취소한다. 변경된 UI 컴포넌트·라벨·수명주기를 `docs/ui-glossary.md`에 최신화한다.

**Blocked by:** 02-realtime-build-phase-ipc-progress, 03-scenario-checkpoints-and-failure-summary

**Status:** ready-for-agent

- [ ] `Verify` 시뮬레이션 결과 수신 시 실행된 시나리오들이 적응형 간격으로 순차 점등되며, 각 스텝마다 해당 시나리오의 실제 `SimulationSnapshot`이 `TestbedPcbBoard`·LED·전압·클럭에 반영된다.
- [ ] `FAIL` 시 실패 시나리오에서 멈춰 인라인 실패 요약과 함께 해당 시점의 하드웨어 상태가 보드에 유지되고 하단 `DiagnosticsDrawer`가 열린다.
- [ ] `PASS` 시 모든 항목 점등 완료와 함께 진행도가 저장되고, `~350ms` 시각 확인 후 `VerifyClearModal`이 열리며, 백그라운드 누적 회귀 경고가 모달과 인라인 카드에 실시간 병합된다.
- [ ] 재생 중 또는 `350ms` 대기 중 스테이지 전환, 리셋, 홈 복귀, 세이브 전환, 재Verify, 언마운트가 발생하면 모든 타이머가 즉시 취소되어 새 상태를 오염시키지 않는다.
- [ ] `docs/ui-glossary.md`가 새로운 `Verify` 진행 UI(세그먼트 틱 바, 빌드 1줄 상태, 시나리오 순차 점등·자동 스크롤·인라인 실패 요약, 보드 연동, 클리어 모달 딜레이)를 반영해 최신화된다.
- [ ] 전체 타입체크(`npm run typecheck`) 및 관련/전체 테스트(`npm test`)가 통과한다.
