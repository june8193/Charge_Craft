# 06 — 에디터 탭·오실로스코프 Electron 보조 창(Pop-out) 및 동기화

**Spec:** [spec.md](../spec.md)

**What to build:** 에디터 탭(코드·문서)과 `Oscilloscope`를 별도 Electron 보조 창으로 분리(버튼·우클릭 메뉴 및 에디터 탭 창 밖 드래그 아웃)하고, 보조 창을 닫으면 메인 창 도킹으로 자동 복귀하며, 메인↔보조 창 간 코드 편집·브레이크포인트·시뮬레이션 파형 프레임·`Snapshot Cursor` 상태를 실시간 IPC로 동기화한다.

**Blocked by:** 03-multi-tab-split-editor-and-tab-dnd, 04-docs-sidebar-toc-and-editor-tab, 05-bottom-panel-oscilloscope-and-split

**Status:** ready-for-agent

- [ ] 메인 프로세스 `AuxiliaryWindowManager`가 에디터 탭(`file`/`doc`) 및 `Oscilloscope` 보조 창의 생성, 중복 분리 방지(기존 창 포커스), 보조 창 닫기 시 메인 자동 복귀, 메인 창 종료 시 일괄 종료를 관리한다.
- [ ] 에디터 탭 우클릭/액션 버튼(`새 창으로 분리`)과 창 경계 밖 드래그 아웃, `Oscilloscope` 헤더의 `새 창으로 분리` 버튼이 보조 창을 연다.
- [ ] 보조 창에서 코드를 수정하거나 브레이크포인트를 토글하면 메인 창과 즉시 동기화되며, 메인 창의 시뮬레이션 실행·파형 프레임·`Snapshot Cursor` 변경이 보조 창(`Oscilloscope` 및 에디터 줄 하이라이트)에 실시간 반영된다.
- [ ] 보조 창이 열린 상태에서 마지막 탭을 닫거나 창을 닫으면 해당 리소스가 메인 창 도킹으로 복귀한다.
- [ ] `AuxiliaryWindowManager` + 동기화 브리지 심 단위 테스트 및 Electron 렌더러 스모크 테스트가 통과한다.
