# 03 — 탭 드래그 아웃 새 창 분리 UX 보강 및 UI 용어 사전 동기화

**Spec:** [spec.md](../spec.md)

**What to build:** 탭을 창 밖이나 `상단 HUD 바 (Top HUD)` / 창 경계 근처로 드래그할 때 `↗ 놓으면 새 창으로 분리` 안내 배지를 표시하고 최대화 창에서도 경계 드롭으로 보조 창 분리가 동작하도록 보강하며, 변경된 UI 요소와 인터랙션을 `docs/ui-glossary.md`에 최신화합니다.

**Blocked by:** 02-tab-dnd-edge-split-and-context-menu

**Status:** ready-for-agent

- [ ] 탭 드래그 중 포인터가 뷰포트 바깥, `상단 HUD 바 (Top HUD)` 영역, 또는 창 경계 임계 영역에 진입하면 `↗ 놓으면 새 창으로 분리` 안내 배지가 표시되고, 에디터 내부로 복귀하거나 드래그가 끝나면 배지가 사라진다.
- [ ] 에디터 내부(탭 재정렬·분할 드롭·패인 간 이동)로 드롭되지 않고 위 분리 영역에서 드롭/종료된 경우 `onPopOutTab`이 호출되어 `보조 창 뷰 (AuxiliaryWindowView)`로 분리된다.
- [ ] 에디터 내부 탭 재정렬·분할 드롭·패인 이동 동작과 경계 분리 판정이 충돌하지 않는다.
- [ ] `docs/ui-glossary.md`의 에디터 상단 바 라벨·설명 및 탭 드래그 분할/새 창 분리 인터랙션 항목이 실제 구현과 일치하도록 최신화된다.
- [ ] 관련 컴포넌트·통합 테스트(`PaneWorkspace`, `AuxiliaryWindowPopout`, `WorkbenchShell`)가 모두 통과한다.
