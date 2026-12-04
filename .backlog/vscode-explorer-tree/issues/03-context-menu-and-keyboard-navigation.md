# 03 — 순수 VS Code 우클릭 컨텍스트 메뉴 및 키보드 탐색

**Spec:** [spec.md](../spec.md)

**What to build:** 순수 VS Code 방식의 우클릭 컨텍스트 메뉴(`New File`, `New Folder`, `Rename`, `Delete`, `Copy Path`)와 탐색기 포커스 기반 키보드 탐색(`↑`/`↓`/`←`/`→`/`Enter`/`F2`/`Delete`/`Escape`)을 구현한다.

**Blocked by:** 02-inline-file-folder-crud-and-confirm-modal

**Status:** ready-for-agent

- [ ] 폴더·파일·탐색기 빈 영역 우클릭 시 대상 유형과 보호 여부에 따라 `New File`, `New Folder`, `Rename`, `Delete`, `Copy Path` 항목이 분기되는 커스텀 컨텍스트 메뉴를 표시한다(바깥 클릭 또는 `Escape`로 닫힘).
- [ ] 컨텍스트 메뉴의 `Copy Path`는 해당 항목의 VFS 상대 경로를 클립보드에 복사한다.
- [ ] 탐색기 트리 영역에 포커스가 있을 때 `↑`/`↓`로 보이는 트리 행 간 포커스/선택을 이동한다.
- [ ] 폴더 행에서 `→`는 접힌 폴더를 펼치거나 이미 펼쳐진 경우 첫 번째 자식으로 이동하고, `←`는 펼쳐진 폴더를 접거나 이미 접힌 경우(또는 파일 행에서) 부모 폴더로 이동한다.
- [ ] `Enter`는 파일 열기 또는 폴더 접기/펼치기를 수행하고, `F2`는 비보호 대상의 인라인 이름변경을 시작하며, `Delete`는 비보호 대상의 커스텀 삭제 확인 모달을 연다.
- [ ] `WorkbenchShell` 통합 테스트에서 우클릭 컨텍스트 메뉴 분기·동작과 키보드 탐색·단축키 흐름을 검증한다.
