# 03 — 중앙 멀티 탭 2패인 분할 에디터 및 탭 DnD

**Spec:** [spec.md](../spec.md)

**What to build:** 기존 `FloatingEditor`와 `FloatingSecondaryEditor`(`Tear-off`)를 대체하는 중앙 도킹 `PaneWorkspace`를 구현하여, 다중 파일 탭 열기·닫기·전환, 좌·우 2패인 분할 및 드래그 가능한 분할선, 탭 드래그 앤 드롭(같은 패인 내 순서 변경 및 패인 간 이동), 디버그 툴바·브레이크포인트 거터·진단 라인 점프를 제공한다.

**Blocked by:** 02-vscode-workbench-shell-and-sidebars

**Status:** ready-for-agent

- [ ] `Explorer`에서 파일을 클릭하면 활성 에디터 패인에 탭이 열리거나 포커스되며, 탭 닫기(`×`)와 미저장/수정 상태가 정상 반영된다.
- [ ] 분할(`Split`) 액션으로 우측 보조 패인을 열고 드래그 가능한 수직 분할선으로 좌·우 비율(`25%~75%`)을 조절할 수 있으며, 보조 패인의 마지막 탭을 닫으면 단일 패인으로 자동 축소된다.
- [ ] 탭 드래그 앤 드롭으로 같은 패인 내 탭 순서를 변경하거나 좌/우 패인 간에 탭을 이동할 수 있다.
- [ ] 시뮬레이션 `PAUSED` 시 디버그 툴바(`Continue`, `Step Over`, `Step Into`, `Inst Step`), 브레이크포인트 거터, 실행 줄 하이라이트 및 `Snapshot Cursor` 읽기 전용 줄 하이라이트가 활성 패인에서 정상 동작한다.
- [ ] `WorkbenchShell` + `createInMemoryWorkspaceBridge` 심에서 멀티 파일 편집·분할·탭 DnD·영속성 복원 테스트가 통과한다.
