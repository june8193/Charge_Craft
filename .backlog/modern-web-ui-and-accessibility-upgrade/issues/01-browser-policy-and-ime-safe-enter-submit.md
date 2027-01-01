# 01 — 브라우저 지원 정책 명문화 및 IME 안전 Enter 제출 수정

**Spec:** [spec.md](../spec.md)

**What to build:** `GEMINI.md`에 Electron 35(Chromium 134) 렌더러와 범용 브라우저 대상 `promo` 페이지의 Browser Support 정책을 명문화하고, 탐색기 인라인 생성/이름변경, 홈 새 세이브 이름 입력, 세이브 관리 이름 변경 3곳에 IME 조합 가드(`isComposing || keyCode === 229`) 및 `<form>`/`submit` 구조를 적용한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] `GEMINI.md`에 렌더러(Electron 35 / Chromium 134 네이티브 기능 허용)와 홍보 페이지(`Baseline Widely Available`) 기준의 Browser Support 정책이 추가된다.
- [ ] 실패하는 테스트(Red)로 3개 입력 필드에서 `isComposing: true` 또는 `keyCode: 229`인 `Enter` keydown 시 조기 제출되지 않고, 일반 `Enter`와 제출 버튼에서는 정상 확정됨을 먼저 검증한다.
- [ ] 3개 입력 필드 모두가 IME 안전 가드와 명시적 `<form>` + `<button type="submit">` 및 접근 가능한 라벨을 갖춘다.
- [ ] `legacy-scan` 재실행 시 `ime-safe-enter-submit` 검증 이슈가 0건으로 해소된다.
