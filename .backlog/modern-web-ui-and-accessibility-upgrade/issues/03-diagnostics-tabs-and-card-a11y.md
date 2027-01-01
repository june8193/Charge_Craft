# 03 — `DiagnosticsDrawer` 탭바 WAI-ARIA/오버플로 및 진단 카드 접근성 개선

**Spec:** [spec.md](../spec.md)

**What to build:** `DiagnosticsDrawer` 하단 8개 탭에 `role="tablist"`/`role="tab"`/`aria-selected`/`role="tabpanel"`, 로빙 방향키 탐색, 색상 단독 의존 없는 활성 언더라인(Forced Colors 대응), 좁은 폭 단일행 가로 스크롤+페이드 힌트, `aria-disabled` 잠금 안내를 적용하고 진단 카드의 비시맨틱 버튼·`Space` `keydown` 처리를 개선한다.

**Blocked by:** 01-browser-policy-and-ime-safe-enter-submit

**Status:** ready-for-agent

- [ ] 하단 패널 탭바가 `role="tablist"`, 각 탭이 `role="tab"` + `aria-selected`, 각 본문이 `role="tabpanel"` + `aria-labelledby`로 연결되고 좌/우 방향키·Home/End로 이동 가능하다.
- [ ] 활성 탭 표시가 색상 단독이 아닌 의사 요소 보더 언더라인을 사용하고, 좁은 폭에서 줄바꿈 없이 단일행 가로 스크롤(`overflow-x: auto`)과 스크롤 가능 페이드 힌트를 제공한다.
- [ ] 잠긴 탭은 키보드 포커스를 유지한 채 해금 조건을 안내(`aria-disabled="true"` 및 활성화 차단)한다.
- [ ] 진단 카드는 네이티브 `<button>`(또는 `Space` `keyup` 분리)으로 동작하고 관련 드로어 테스트와 `docs/ui-glossary.md`가 최신화된다.
