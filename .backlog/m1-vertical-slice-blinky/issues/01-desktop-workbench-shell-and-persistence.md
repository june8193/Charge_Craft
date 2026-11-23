# 01 — 데스크톱 워크벤치 셸 & 오버레이 VFS 영속화

**Spec:** [spec.md](../spec.md)

**What to build:** Electron 데스크톱 앱을 실행하면 100% 풀스크린 `Testbed` 배경 무대 위에 드래그·최소화·좌측 스냅·`Peek`(투명화)이 동작하는 VS Code형 메인 플로팅 에디터(CodeMirror 6, 접이식 폴더 트리, Ch 1 `🔒` 잠금 슬롯 사전 노출)가 표시되며, 플레이어가 편집한 `src/main.c`와 창 레이아웃 좌표가 읽기 전용 오버레이 VFS(`mtimeSeq`) 및 로컬 원자적 저장소를 통해 앱 재시작 후에도 비파괴 보존되는 첫 수직 슬라이스.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] Electron + React + TypeScript + Vitest 기반 데스크톱 프로젝트와 순수 TS 코어 격리 구조가 구축되어 타입체크와 테스트가 통과한다.
- [ ] `WorkspaceVfs`가 읽기 전용 시스템 오버레이 계층과 플레이어 쓰기 계층(`src/main.c`)을 병합 조회하며, 읽기 전용 파일 수정 및 루트 탈출 경로(`..`, 절대 경로)를 거부하고, 플레이어 파일 쓰기 시 `mtimeSeq`가 단조 증가한다.
- [ ] `WorkspacePersistence`가 `InMemoryStorage` 및 임시 디렉터리 `LocalFsStorage`(원자적 쓰기) Adapter를 통해 `SaveEnvelope`(`schemaVersion: 1`, 바이너리 아티팩트 제외)을 저장·복원하며, 기존 플레이어 파일을 덮어쓰지 않고 뷰포트 리사이즈 시 플로팅 창 좌표를 화면 안으로 클램핑한다.
- [ ] Electron 렌더러(`contextIsolation: true`, `nodeIntegration: false`)에 풀스크린 `Testbed` 무대, 상단 HUD(`[1. Lab & Code]`, `[🔒 2. Build Pipeline]`, `[3. Tech Tree & Cert]`, `Peek` 토글), 하단 좌측 런처 바(`Main Editor`, `🔒 Oscilloscope`, `Datasheet`), 그리고 CodeMirror 6 기반 메인 플로팅 에디터(폴더 트리, `src/main.c` 탭, 잠금 슬롯 `🔒 include/`, `🔒 + New File`, `🔒 Makefile`)가 동작하고 편집/창 좌표가 IPC를 통해 영속화된다.
