# 01 — 에디터 상단 바 액션 영역 제거 및 탭 전용 바 단순화

**Spec:** [spec.md](../spec.md)

**What to build:** 에디터 상단 바(Tab Bar) 우측의 액션 영역(`↗ 새 창으로 분리`, `Split`, `Build`, `.i Preview`, `Flash/SRAM` 메모리 배지)을 모두 제거해 순수 탭 전용 바로 단순화하고, `Sandbox Run`/`Verify` 자동 빌드·하단 패널·상태바·Stage 0-1 스포트라이트 분할 토글 등 기존 대체 경로가 회귀 없이 동작하도록 관련 테스트를 갱신합니다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] 에디터 상단 바에서 우측 액션 영역(`↗ 새 창으로 분리`, `Split`, `Build`, `.i Preview`, `Flash/SRAM` 메모리 배지)이 렌더링되지 않고 탭 목록 및 탭 닫기만 표시된다.
- [ ] 탭 우클릭 컨텍스트 메뉴의 `↗ 새 창으로 분리` 및 탭 창 밖 드래그 아웃 분리가 기존과 동일하게 동작한다.
- [ ] `Build` 버튼 제거 후에도 `Testbed`의 `Sandbox Run`·`Verify` 실행 시 자동 빌드가 정상 수행되며, `DiagnosticsDrawer`(`.i Preview`·`↗ 새 창으로 분리`·`◫ Split Watch`), `Status Bar`의 `Flash/SRAM` 배지, Stage `0-1` 스포트라이트 `[◫ 코드와 나란히 보기]`가 유지된다.
- [ ] 제거된 탭 바 버튼을 참조하던 기존 컴포넌트·통합 테스트가 새 UI 계약에 맞게 정리되고 관련 테스트 스위트가 모두 통과한다.
