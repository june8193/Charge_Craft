# 01 — 저장소 포트 분리 및 SaveManifestV4 순수 도킹 레이아웃 엄격화

**Spec:** [spec.md](../spec.md)

**What to build:** `StorageBackend` 포트·`InMemoryStorage`·공통 영속 값 타입을 구세대 V3 영속화 모듈에서 독립시키고, `SaveMigrationRegistry`(`v1 → v4`)가 레거시 플로팅 레이아웃을 `DockedWorkbenchLayout`으로 확정 변환하도록 개선하여 `SaveManifestV4.workbenchLayout`을 순수 `DockedWorkbenchLayout` 단일 타입으로 엄격화한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] `StorageBackend`, `InMemoryStorage`, `ViewportSize`, `StageProgressEntry`, `MilestoneSnapshotRecord` 등 현행 핵심 타입이 독립 모듈로 분리되어 `LocalFsStorage`, `SaveDirectoryStore`, IPC 계약, 커리큘럼 레지스트리, 검증 러너가 구세대 V3 영속화 클래스 파일에 의존하지 않는다.
- [ ] `SaveMigrationRegistry`를 통한 `v1~v3` 세이브 및 `v1~v3` ZIP 업캐스트 완료 시 `manifest.workbenchLayout`이 항상 유효한 `DockedWorkbenchLayout`으로 확정 변환된다.
- [ ] `SaveManifestV4.workbenchLayout` 타입에서 레거시 플로팅 `WorkbenchLayout` 유니온이 제거되고 `DockedWorkbenchLayout`만 허용된다.
- [ ] 기존 디스크나 ZIP에 레거시 플로팅 레이아웃 객체를 품고 저장된 구 `schemaVersion: 4` 매니페스트를 로드/가져오기할 때도 손상 격리되지 않고 `DockedWorkbenchLayout`으로 안전하게 정규화된다.
- [ ] V4 세이브 저장소 · 마이그레이션 · ZIP 휴대성 공개 인터페이스 심에서 `v1~v4` 도킹 레이아웃 확정 및 구 v4 호환성 테스트를 통과하고 타입체크를 통과한다.
