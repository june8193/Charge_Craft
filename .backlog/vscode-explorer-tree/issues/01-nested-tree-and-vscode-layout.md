# 01 — VS Code 스타일 중첩 폴더 트리 및 탐색기 레이아웃

**Spec:** [spec.md](../spec.md)

**What to build:** `ExplorerSidebar`에 임의 깊이 중첩 폴더 트리 모델과 순수 VS Code Explorer 레이아웃(`CHARGE_CRAFT` 접기/펼치기 섹션 헤더, 상단 툴바 아이콘, 1단계 일반 트리 펼침, 셰브론, 폴더/확장자 SVG 아이콘, 수직 인덴트 가이드, 파일명만 표시하는 플랫 행, Ch 4 이전 잠금 `Makefile` 루트 배치)을 구현한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] 파일 경로 목록과 세션 빈 폴더 목록을 병합해 임의 깊이의 일반 트리(Compact Folders 미적용)를 생성하고, `include`·`src`는 비어 있어도 항상 표시하며 동일 깊이에서 폴더 우선 알파벳 정렬 후 파일을 정렬한다.
- [ ] 루트 레벨 `Makefile`(또는 Ch 4 이전 잠금 슬롯 `🔒 Makefile`)은 폴더 아래 루트 레벨에 표시한다.
- [ ] 접기/펼치기 가능한 워크스페이스 섹션 헤더(`CHARGE_CRAFT`)와 상단 툴바 버튼(`New File`, `New Folder`, `Collapse All`)을 렌더링한다.
- [ ] 파일 행에는 전체 경로 대신 파일명(basename)만 플랫 전체 폭 행으로 표시하고, depth별 수직 인덴트 가이드, 폴더 셰브론(`▾`/`▸`), 폴더/확장자(`.c`, `.h`, `Makefile`) SVG 아이콘을 렌더링한다.
- [ ] 폴더 클릭 시 접기/펼치기가 토글되고, `Collapse All` 클릭 시 모든 열린 폴더가 접히며, 기존 `data-testid` 계약(`explorer-sidebar`, `explorer-new-file-btn`, `explorer-file-<path>`)이 유지된다.
- [ ] 트리 모델 순수 함수 단위 테스트와 `WorkbenchShell` 통합 테스트에서 중첩 트리 렌더링, 정렬, 접기/펼치기, 파일 선택을 검증한다.
