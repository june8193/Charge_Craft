# 07 — 플로팅 창 레거시 제거 및 UI 용어 사전·ADR 갱신

**Spec:** [spec.md](../spec.md)

**What to build:** 도킹 워크벤치 전환 후 더 이상 사용하지 않는 인앱 플로팅 창 프레임·리사이즈 핸들·드래그 훅·하단 런처 바·플로팅 전용 CSS를 제거하고, `docs/ui-glossary.md`와 ADR-0005 대체 ADR 문서를 최신 UI 구조에 맞게 갱신한 뒤 전체 단위 테스트·타입체크·Electron 빌드를 최종 검증한다.

**Blocked by:** 06-electron-auxiliary-window-popout

**Status:** ready-for-agent

- [ ] 미사용 플로팅 창 레거시 컴포넌트·훅·CSS 규칙이 코드베이스에서 깔끔하게 제거된다.
- [ ] `docs/ui-glossary.md`의 전체 ASCII 레이아웃 맵, 영역·창별 용어 표, 인터랙션 상태 사전이 VS Code 도킹 워크벤치 및 Electron 보조 창 구조로 최신화된다.
- [ ] ADR-0005를 대체(Supersede)하는 새 ADR 문서가 작성되어 플로팅 창 폐기 사유, 도킹 + Electron 보조 창 결정, `Snapshot Cursor` 보존 결정이 기록된다.
- [ ] `npm run typecheck`, `npm test`, `npm run test:e2e`, `npm run electron:build`가 모두 오류 없이 통과한다.
