# 03 — 미사용 플로팅 레이아웃 기하 코드·V3 영속화·구형 테스트 정리

**Spec:** [spec.md](../spec.md)

**What to build:** 프로덕션 호출자가 0건이 된 `ADR-0005` 인앱 플로팅 창 스냅·8방향 리사이즈·포커스 수학, 구세대 단일 파일 `WorkspacePersistence` 클래스, V3 전용 ZIP 내보내기/가져오기 함수를 제거하고(`v1~v3` 업캐스트 로직은 `SaveMigrationRegistry`/V4 ZIP 임포터 내부 구현으로만 유지), 죽은 코드를 대상으로 하던 구형 테스트를 정리한다.

**Blocked by:** `02-unify-tech-tree-zip-through-save-repository`

**Status:** ready-for-agent

- [ ] 미사용 인앱 플로팅 창 상태/스냅/언스냅/최대화/8방향 리사이즈/분할선 기하 함수들이 프로덕션 코드에서 완전히 제거된다.
- [ ] 구세대 단일 파일 `WorkspacePersistence` 클래스와 V3 전용 `exportWorkspaceZip` / `importWorkspaceZip` / `importDockedWorkspaceZip` 공개 함수가 제거된다.
- [ ] `v1 → v2 → v3 → v4` 레거시 `workspace.json` 자동 전환, 사전 백업, 시나리오 리비전 `needs_reverify` 마이그레이션, `v1~v4` ZIP 가져오기 호환성이 V4 세이브 저장소 공개 인터페이스 심에서 누락 없이 검증된다.
- [ ] 삭제된 플로팅 창 기하 및 V3 저장소 클래스 전용 구형 테스트를 제거하고 전체 테스트 수트 및 타입체크를 모두 통과한다.
