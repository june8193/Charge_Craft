# 03 — Testbed 실행/채점 그룹 분리 및 접이식 사용법 미니 가이드

**Spec:** [spec.md](../spec.md)

**What to build:**
`Testbed` 컨트롤 영역에서 `Sandbox Run`과 `Verify` 두 버튼을 유지하되, **「실험실 실행 (Sandbox)」**(`Sandbox Run`, `Pause`, `Reset`, `Speed`)과 **「미션 채점 · 제출 (Verify)」**(`Verify`)으로 시각적 그룹을 분리하고 각 버튼에 역할 설명 호버 툴팁을 추가합니다. 또한 `Testbed` 헤더에 접이식 `? 사용법` 버튼과 2단계 사용 흐름(`Sandbox Run`으로 `main()` 자유 실행·관찰 → `Verify`로 자동 채점 제출)을 안내하는 미니 가이드를 E2E 구현합니다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

## Acceptance Criteria

- [ ] `Testbed` 컨트롤 바가 「실험실 실행 (Sandbox)」 그룹(`Sandbox Run`, `Pause`, `Reset`, `Speed`)과 「미션 채점 · 제출 (Verify)」 그룹(`Verify`)으로 시각적으로 구분되어 렌더링됩니다.
- [ ] `Sandbox Run`, `Pause`, `Reset`, `Verify` 각 버튼에 역할과 동작 차이를 설명하는 호버 툴팁(`title`)이 제공됩니다.
- [ ] `Testbed` 헤더에 `? 사용법` 토글 버튼이 추가되어 클릭 시 `Sandbox Run` vs `Verify` 역할과 사용 순서를 안내하는 미니 가이드를 펼치거나 접을 수 있습니다.
- [ ] 기존 `SandboxTestbed` 및 `VerifyWorkflow` 테스트 동작을 유지하면서 신규 그룹 분리 및 `? 사용법` 토글 TDD 테스트가 통과합니다.
