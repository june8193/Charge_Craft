# 03 — 중앙 분할선(Split Divider) 비율 조절

**Spec:** [spec.md](../spec.md)

**What to build:** 좌측 스냅 창과 우측 스냅 창이 동시에 열려 있을 때 두 창 경계에 드래그 가능한 중앙 분할선(Split Divider)을 표시하고, 드래그로 분할 비율(`splitRatio`)을 `30:70` ~ `70:30` 범위에서 조절하면 좌/우 스냅된 모든 창이 동시에 리사이즈되며 조정된 비율이 영속화·뷰포트 리사이즈에도 유지되도록 구현한다.

**Blocked by:** 02-edge-drag-snap-and-ghost-preview

**Status:** ready-for-agent

- [ ] 열려 있고 최소화되지 않은 `snapEdge === 'left'` 창과 `snapEdge === 'right'` 창이 동시에 존재할 때만 중앙 분할선이 렌더링된다.
- [ ] 중앙 분할선을 드래그하면 `splitRatio`가 `0.3` ~ `0.7` 범위로 클램핑되어 갱신되고, 좌측 스냅 창과 우측 스냅 창의 너비 및 x 좌표가 즉시 동기화된다.
- [ ] `splitRatio`가 워크스페이스 저장/로드 시 영속화되며, 뷰포트 리사이즈 후에도 해당 비율로 좌/우 스냅 창이 재정렬된다.
- [ ] 한쪽 스냅 창이 닫히거나 최소화·언스냅·개별 리사이즈되어 양쪽 스냅 쌍이 깨지면 중앙 분할선이 즉시 사라진다.
- [ ] `docs/ui-glossary.md`에 중앙 분할선(Split Divider) 용어와 동작이 추가된다.
- [ ] `WorkbenchLayout` 분할 비율 테스트 및 `WorkbenchShell` 분할선 드래그 통합 테스트가 모두 통과한다.
