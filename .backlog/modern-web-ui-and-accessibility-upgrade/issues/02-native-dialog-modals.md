# 02 — 커스텀 `div` 모달 7종의 네이티브 `<dialog>` 전환

**Spec:** [spec.md](../spec.md)

**What to build:** 스테이지 목표, 클리어, 세이브 관리, 홈 새 세이브, 테크 트리, 탐색기, 워크벤치 확인 모달 7종을 네이티브 `<dialog>` + `showModal()` 기반으로 전환해 Top Layer, 배경 `inert`, 포커스 트랩, `Esc` 닫기, 포커스 복귀, 필요 모달 `closedby="any"`, `overscroll-behavior: contain`, 파괴적 확인의 안전한 `autofocus`를 제공하고 `docs/ui-glossary.md`를 동기화한다.

**Blocked by:** 01-browser-policy-and-ime-safe-enter-submit

**Status:** ready-for-agent

- [ ] 7종 모달이 모두 네이티브 `<dialog>`로 렌더링되고 중복 `role="dialog"`/`aria-modal`·수동 전역 `Escape` 리스너 없이 `aria-labelledby`로 제목이 연결된다.
- [ ] 백드롭 닫기가 필요한 모달은 `closedby="any"`를 선언하고(jsdom 등 미지원 환경 안전 처리 포함), 파괴적 확인 모달은 안전 버튼(`취소`)에 `autofocus`가 배치된다.
- [ ] 스타일시트에 `dialog:modal { overscroll-behavior: contain; }` 및 `dialog::backdrop { overflow: hidden; overscroll-behavior: contain; }` 규칙이 적용되고 `body`/`html` 스크롤 잠금 해킹을 쓰지 않는다.
- [ ] 관련 모달/워크플로 테스트가 모두 통과하고 `docs/ui-glossary.md`가 최신화된다.
