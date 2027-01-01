# 05 — 인라인 개념 팝오버/툴팁 및 스포트라이트 투어 Top Layer 현대화

**Spec:** [spec.md](../spec.md)

**What to build:** `InlineConceptText` 팝오버를 `popover="auto"`와 `@supports` 게이팅된 CSS Anchor Positioning으로 전환(호버 툴팁 WCAG 1.4.13 준수 보강)하고, `SpotlightOverlay` 온보딩 투어를 `<dialog popover="manual">` + `aria-labelledby` + 명시적 포커스 관리로 현대화하며 `docs/ui-glossary.md`를 동기화한다.

**Blocked by:** 01-browser-policy-and-ime-safe-enter-submit

**Status:** ready-for-agent

- [ ] 인라인 개념 팝오버가 `popover="auto"`로 Top Layer에 렌더링되고 전역 수동 `pointerdown`/`keydown` 리스너 의존을 줄이며 `@supports (position-area: ...)` 게이팅으로 안전하게 배치된다.
- [ ] 인라인 개념 툴팁이 WCAG 1.4.13(호버 가능·`Esc` 해제·트리거 유지)을 만족하고, Chromium 143+ 전용 기능(`interestfor`, `popover="hint"`, `container-type: anchored`)은 사용하지 않는다.
- [ ] `SpotlightOverlay`가 `<dialog popover="manual">` + `aria-labelledby`로 동작하며 단계 진입/종료 시 포커스 이동과 복귀가 명확하고 `docs/ui-glossary.md`가 최신화된다.
- [ ] 스포트라이트 워크스루 및 인라인 개념 UI 테스트가 모두 통과한다.
