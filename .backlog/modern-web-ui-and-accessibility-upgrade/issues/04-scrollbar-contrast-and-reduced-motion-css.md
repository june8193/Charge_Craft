# 04 — 스크롤바 충돌 제거·고대비 대응 및 전역 `prefers-reduced-motion` 적용

**Spec:** [spec.md](../spec.md)

**What to build:** 전역 스타일시트의 충돌하는 `*::-webkit-scrollbar` 죽은 규칙을 정리하고 CSS 변수 기반 `scrollbar-color`/`scrollbar-width`(배경 대비 3:1 이상) 및 `@media (prefers-contrast: more)` 고대비 오버라이드를 도입하며, 4개 `@keyframes`와 공간/반복 모션 트랜지션에 개별 `prefers-reduced-motion` 분기를 적용한다.

**Blocked by:** 01-browser-policy-and-ime-safe-enter-submit

**Status:** ready-for-agent

- [ ] 표준 `scrollbar-color`/`scrollbar-width`와 충돌하는 비표준 `*::-webkit-scrollbar*` 중복 블록이 제거(또는 필요 시 `@supports not (scrollbar-color: auto)` 내부로 격리)된다.
- [ ] 기본 스크롤바 썸 색상이 어두운 배경(`#18181b`) 대비 WCAG 1.4.11 기준(3:1 이상)을 충족하고 `@media (prefers-contrast: more)` 오버라이드가 정의된다.
- [ ] 4개 `@keyframes`(`cc-spin`, `cc-pcb-flow`, `cc-pcb-pulse`, `cc-verify-pulse`) 및 공간 모션 트랜지션이 전역 `0.01ms` 해킹 없이 개별 `prefers-reduced-motion` 분기로 처리된다(색상/배경 전환은 유지).
- [ ] CSS 토큰·미디어쿼리 계약 테스트가 모두 통과한다.
