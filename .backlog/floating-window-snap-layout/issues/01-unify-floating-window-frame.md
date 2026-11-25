# 01 — 공용 플로팅 창 프레임 통일 및 수동 Snap Left 제거

**Spec:** [spec.md](../spec.md)

**What to build:** `보조 플로팅 에디터`와 `플로팅 오실로스코프`를 포함한 6개 플로팅 창을 모두 공용 `플로팅 창 프레임`으로 통일하여 일관된 8방향 리사이즈·최대화/복원·더블클릭 최대화·닫기(`×`) 크롬을 제공하고, `메인 플로팅 에디터` 타이틀바의 기존 수동 `Snap Left` 버튼을 제거한다(`플로팅 오실로스코프`의 `Snap Bottom` 버튼은 유지).

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] 6개 플로팅 창(`Main Editor`, `Secondary Editor`, `Datasheet`, `Oscilloscope`, `Testbed`, `Briefing`)이 모두 공용 `플로팅 창 프레임`을 사용한다.
- [ ] `Secondary Editor`와 `Oscilloscope`에서 8방향 리사이즈 핸들, 최대화/복원(`□`/`❐`), 타이틀바 더블클릭 최대화, 최소화(`_`), 닫기(`×`)가 정상 동작한다.
- [ ] `Main Editor` 타이틀바에서 기존 수동 `Snap Left`/`Unsnap` 버튼이 제거되었고, 타이틀바에 좌/우 스냅 버튼이 존재하지 않는다.
- [ ] `Oscilloscope` 타이틀바의 `Snap Bottom`/`Unsnap` 버튼은 기존처럼 유지되고 동작한다.
- [ ] `Peek` 투명화(및 `Testbed` 창 예외)와 기존 창 포커스 동작이 회귀 없이 유지된다.
- [ ] `docs/ui-glossary.md`가 변경된 타이틀바 구성과 공용 창 프레임 적용 범위에 맞게 갱신된다.
- [ ] 관련 단위/통합 테스트가 모두 통과한다.
