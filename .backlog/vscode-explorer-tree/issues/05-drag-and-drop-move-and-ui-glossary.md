# 05 — 드래그 앤 드롭 파일·폴더 이동 및 UI 용어 사전 갱신

**Spec:** [spec.md](../spec.md)

**What to build:** 파일 및 사용자 생성 하위 폴더를 다른 폴더로 드래그 앤 드롭 이동하는 기능(드롭 대상 하이라이트, 보호 대상·루트·자기 하위 폴더 드롭 차단, 충돌 피드백, `BuildConfig`·`DockedWorkbenchLayout` 동기화)을 구현하고 프로젝트 UI 용어 사전을 최신화한다.

**Blocked by:** 02-inline-file-folder-crud-and-confirm-modal

**Status:** ready-for-agent

- [ ] 비보호 파일 및 사용자 생성 하위 폴더를 드래그해 `src/`, `include/` 및 그 하위 폴더에 드롭하면 경로가 이동되고, `BuildConfig`·열린 에디터 탭(`DockedWorkbenchLayout`)·빈 폴더 상태가 일괄 동기화된다.
- [ ] 드래그 오버 시 유효한 대상 폴더 행을 시각적으로 하이라이트한다.
- [ ] 보호 대상(`src`, `include`, `src/main.c`, `Makefile`)의 드래그 시작과 루트 레벨·자기 자신·자기 하위 폴더로의 드롭, 이름 충돌 이동을 차단하고 인라인 에러 피드백을 표시한다.
- [ ] `WorkbenchShell` 통합 테스트 및 트리 모델 순수 함수 단위 테스트로 파일·폴더 드래그 앤 드롭 이동과 차단 규칙을 검증한다.
- [ ] 개편된 `ExplorerSidebar`의 화면 라벨, 영역 구성, 인터랙션 상태를 프로젝트 UI 용어 사전에 최신화한다.
