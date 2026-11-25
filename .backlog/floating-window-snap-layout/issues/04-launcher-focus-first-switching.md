# 04 — 하단 도구 런처 바 포커스 우선(Focus-first) 전환

**Spec:** [spec.md](../spec.md)

**What to build:** `하단 도구 런처 바`의 모든 창 버튼(`Main Editor`, `Testbed`, `Secondary Editor`, `Oscilloscope`, `Datasheet`, `Briefing`)을 포커스 우선 동작으로 통일해, 닫힘·최소화 상태의 창은 열고 최상단으로 올리고, 열려 있으나 다른 창 뒤에 가려진 창은 최소화하지 않고 최상단으로 가져오며, 이미 최상단에 포커스된 창일 때만 최소화되도록 개선한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] 닫혀 있거나 최소화된 창을 하단 도구 런처 바에서 클릭하면 열림/복원 상태가 되면서 현재 가장 높은 `zIndex`를 부여받아 맨 앞에 표시된다.
- [ ] 열려 있으나 다른 창 뒤에 가려진(`zIndex`가 최상단이 아닌) 창을 하단 도구 런처 바에서 클릭하면, 최소화되거나 닫히지 않고 최상단 `zIndex`로 올라온다.
- [ ] 이미 열려 있고 표시 중인 창들 중 최상단 `zIndex`를 가진 창을 하단 도구 런처 바에서 클릭하면 최소화(`isMinimized: true`)된다.
- [ ] `Datasheet`, `Secondary Editor`, `Oscilloscope`를 포함한 6개 창 모두 동일한 포커스 우선 규칙으로 동작하며, 창의 기존 위치·크기·스냅 상태는 그대로 유지된다.
- [ ] `docs/ui-glossary.md`의 `하단 도구 런처 바` 설명이 포커스 우선 동작에 맞게 갱신된다.
- [ ] `WorkbenchShell` 통합 테스트에서 가려진 창 포커스 상승, 복원 시 최상단 포커스, 최상단 창 재클릭 시 최소화가 검증되고 통과한다.
