# 04 — 전체 검색, 보조 창 분리 및 마일스톤 스냅샷 docs 보존 통합

**Spec:** [spec.md](../spec.md)

**Blocked by:** 03-mermaid-inline-diagram-block

**What to build:** 메인 2패인 에디터, 분리된 보조 창(`↗ 새 창으로 분리`), 전체 검색(`Ctrl+Shift+F`), 챕터 인증 마일스톤 스냅샷 복원 등 워크벤치 전반에 `docs/` 마크다운 메모가 자연스럽게 통합되도록 연결하고 전체 빌드·테스트를 최종 검증한다.

**Status:** ready-for-agent

- [ ] `PaneWorkspace`와 `AuxiliaryWindowView`에서 `.md` 파일 탭을 `MarkdownFileEditor`로 렌더링하여, 2패인 분할(`docs/memo.md` + `src/main.c` 동시 작업) 및 보조 창 분리 후 양방향 실시간 IPC 동기화가 동작하도록 한다.
- [ ] `WorkspaceSearch`의 검색 대상에 `docs/`를 포함하여 `Ctrl+Shift+F`에서 마크다운 메모 내용이 검색되도록 하고, 검색 매치 클릭 시 해당 `.md` 탭을 열고 `Raw` 모드로 전환해 정확한 줄·열 위치로 커서를 이동시킨다.
- [ ] `MilestoneSnapshots`의 스냅샷 캡처, Diff 계산, `전체 파일 복원`에서 `docs/` 하위 경로를 제외하여 챕터 인증 스냅샷 복원 시 플레이어의 설계 메모가 덮어쓰이거나 삭제되지 않도록 보장한다.
- [ ] `docs/ui-glossary.md`에 최종 UI 용어 및 인터랙션 상태가 누락 없이 반영되었는지 점검한다.
- [ ] 통합 TDD 테스트를 추가하고 `npm run typecheck`, `npm test`, `npm run build`, `npm run electron:build`를 모두 통과시킨다.
