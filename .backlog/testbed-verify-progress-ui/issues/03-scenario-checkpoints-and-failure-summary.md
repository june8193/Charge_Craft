# 03 — 시나리오별 MCU 스냅샷 체크포인트 및 인라인 실패 요약 캡처

**Spec:** [spec.md](../spec.md)

**What to build:** Ch 0~2 및 `b3`의 모든 C 검증 하네스(14개)에 시나리오 통과 체크포인트 `ecall`(`VERIFY_SYSCALL_SCENARIO_PASS`)을 추가하고(`b3`는 사이클 측정 구간 바깥에 배치), Ch 3~5 `PhysicalPinVerifier`에서도 각 시나리오 완료 시점의 실제 `SimulationSnapshot`을 캡처하도록 확장한다. `VerificationRunner`는 실행 중 `HardFault`나 `timeout`이 발생해도 이미 체크포인트를 통과한 이전 시나리오들을 `'passed'`로 보존하고 멈춘 시나리오를 `'failed'`로 귀속시키며, 실패한 시나리오의 핵심 1줄 `failureSummary`(기대값/실제값, 핀 불일치, HardFault 사유, 타임아웃 안내)를 기록한다. `VerifyScenarioList` 및 `Testbed` 카드에서는 실패 행 바로 아래에 해당 `failureSummary`를 인라인 표시하면서 기존 `DiagnosticsDrawer` 자동 오픈과 소스 줄 점프를 그대로 유지한다.

**Blocked by:** 01-instant-progress-card-and-state-machine

**Status:** ready-for-agent

- [ ] 검증용 `crt0`와 Ch 0~2 및 `b3` 14개 검증 하네스가 각 시나리오 검증 직후 체크포인트 `ecall`을 호출하며, `b3` 사이클 예산 측정(`<= 30,000 cyc`)에는 0 사이클 영향만 준다.
- [ ] `VerificationRunner`와 `PhysicalPinVerifier`가 통과한 각 시나리오의 실제 `SimulationSnapshot`과 실패 시나리오의 `snapshot` 및 1줄 `failureSummary`를 `VerificationScenarioResult`에 기록한다.
- [ ] 검증 중 `HardFault` 또는 `timeout` 발생 시 이전 체크포인트 통과 시나리오는 `'passed'`(스냅샷 유지)로, 중단 시점 시나리오는 `'failed'`로 정확히 판정한다.
- [ ] `VerifyScenarioList`가 `showFailureSummary` 활성 시 실패 항목 바로 아래에 인라인 실패 요약을 렌더링한다(`VerifyClearModal`에서는 미표시).
- [ ] 기존 전 22개 스테이지 골든 펌웨어 회귀 테스트 및 `PhysicalPinVerification` 테스트가 모두 통과한다.
