# Spec: V4 세이브 저장소 단일화 및 구세대 영속화·플로팅 레이아웃 제거 (V4 Save Repository Consolidation)

## Problem Statement (문제 정의)

`Charge Craft`는 `ADR-0008`을 통해 인앱 플로팅 멀티윈도우를 100% VS Code 스타일 도킹 워크벤치(`DockedWorkbenchLayout`)로 교체했고, `ADR-0010`을 통해 단일 `workspace.json` 저장 방식을 세이브별 독립 디렉토리(`saves/<saveId>/`, `SaveManifestV4`)로 전환했다. 그러나 세대 교체 이후 구세대 구현이 정리되지 않고 3개 세대가 적층된 채 남아 있어 다음과 같은 아키텍처 누수와 결함이 발생하고 있다:

1. **약 1,100줄의 미사용 구세대 영속화·플로팅 코드 잔존**: 프로덕션 호출자가 0건인 `ADR-0005` 시절 인앱 플로팅 창 스냅·8방향 리사이즈·런처 포커스 수학(~680줄), 구세대 단일 파일 `WorkspacePersistence` 클래스, V3 전용 ZIP 내보내기/가져오기 함수들이 프로덕션 모듈에 그대로 남아 있다.
2. **`SaveManifestV4` 스키마의 플로팅 레이아웃 유니온 누수**: `v3 → v4` 마이그레이션 단계가 레거시 플로팅 레이아웃을 도킹 레이아웃으로 확정 변환하지 않아 `SaveManifestV4.workbenchLayout` 타입이 여전히 구형 플로팅 레이아웃과의 유니온으로 열려 있고, 결과적으로 `schemaVersion: 4` 매니페스트조차 로드나 ZIP 가져오기 시점마다 레이아웃 마이그레이션을 반복 수행해야 한다.
3. **인게임 테크 트리 ZIP 휴대성의 저장소 Seam 우회**: 홈 화면 세이브 관리는 브리지의 V4 세이브 저장소(`exportSaveZip` / `importSaveZip`)를 사용하는 반면, 인게임 테크 트리 오버레이는 렌더러에서 직접 합성 매니페스트를 조립해 ZIP을 내보내고 V3 ZIP 가져오기 폴백을 유지하고 있어 원본 `createdAt` 타임스탬프와 예약된 하드웨어 도메인(`domains.hardware`, `circuits/`) 데이터가 유실될 수 있다.
4. **역방향 모듈 의존성 및 구형 테스트 중복**: 로컬 파일시스템 어댑터, IPC 계약, 커리큘럼 레지스트리, 검증 러너가 공통 타입(`StorageBackend`, `ViewportSize`, `StageProgressEntry`)을 폐기 대상인 구세대 V3 영속화 파일에서 임포트하고 있으며, 약 800줄 이상의 테스트가 죽은 플로팅 창 수학 및 V3 저장소 클래스를 검증하는 데 소비되고 있다.

## Solution (해결 방안)

V4 다중 세이브 디렉토리 저장소(`SaveDirectoryStore` + `SaveMigrationRegistry` + V4 ZIP 아카이브)를 **유일한 영속화 및 휴대성 Deep Module**로 단일화하고, 구세대 플로팅 레이아웃 및 V3 영속화 세대를 완전히 접는다(Collapse).

1. **저장소 포트 및 공통 영속 타입 독립**: `StorageBackend`, 인메모리 저장소 어댑터, 뷰포트·진행도·스냅샷 공통 데이터 타입을 깨끗한 독립 모듈로 분리해 모든 상위·하위 모듈이 구세대 V3 영속화 모듈에 의존하지 않게 한다.
2. **마이그레이션 파이프라인 내 도킹 레이아웃 확정 및 엄격한 V4 매니페스트**: `SaveMigrationRegistry`(`v1 → v2 → v3 → v4`)가 레거시 플로팅 레이아웃을 `DockedWorkbenchLayout`으로 확정 변환하도록 흡수하여, `SaveManifestV4.workbenchLayout`을 순수 `DockedWorkbenchLayout` 단일 타입으로 잠근다(기존 디스크에 구형 레이아웃 형태로 저장된 v4 파일이 있더라도 로드 정규화에서 도킹 레이아웃으로 안전하게 복구).
3. **테크 트리 ZIP 내보내기/가져오기의 V4 저장소 단일 경로화**: 인게임 테크 트리의 ZIP 내보내기와 가져오기(`현재 세이브에 덮어쓰기` / `새 세이브로 가져오기`)가 모두 워크스페이스 브리지의 V4 세이브 저장소 인터페이스를 통과하도록 통일해 `createdAt`, `files/`, `snapshots/`, `circuits/`, `domains.hardware`를 무손실 보존한다.
4. **구세대 사체 코드 및 구형 테스트 제거(Replace, don't layer)**: 프로덕션 참조가 0건이 된 인앱 플로팅 창 기하 연산, `WorkspacePersistence` 클래스, V3 전용 ZIP 함수 및 폐기된 구형 플로팅/V3 단위 테스트를 제거하고 모든 `v1~v4` 호환성 검증을 V4 세이브 저장소 Seam으로 일원화한다.

## User Stories (사용자 스토리)

1. As a 구버전(`v1~v3`) 세이브나 구버전 `.zip` 백업을 보유한 플레이어, I want 세이브 자동 전환이나 `.zip` 가져오기를 수행했을 때 내 소스코드·진행도·인증 스냅샷이 100% 보존된 채 즉시 깔끔한 V4 도킹 워크벤치 레이아웃으로 확정 저장되길 원한다, so that 이후 로드할 때마다 레거시 레이아웃 잔재 없이 일관되게 플레이할 수 있다.
2. As a 인게임 테크 트리에서 `.zip` 백업을 내보내거나 가져오는 플레이어, I want 홈 화면의 `세이브 관리`에서 내보낼 때와 완전히 동일한 V4 세이브 저장소 경로로 처리되어 세이브 생성 시각과 하드웨어 확장 슬롯까지 손실 없이 보존되길 원한다, so that 어디서 백업하든 동일한 무결성을 보장받을 수 있다.
3. As a 코드베이스를 탐색·수정하는 개발자/에이전트, I want 영속화 모듈을 열었을 때 현재 실제로 작동하는 V4 디렉토리 저장소와 선언적 마이그레이션 파이프라인만 존재하고 폐기된 플로팅 창 수학이나 V3 저장소 클래스가 섞여 있지 않길 원한다, so that 죽은 코드에 혼동되지 않고 빠르게 변경을 수행할 수 있다.

## Implementation Decisions (구현 결정사항)

- **독립 저장소 포트(`StorageBackend`) Seam**:
  - 원자적 텍스트 읽기/쓰기, 디렉토리 접두사 목록 조회, 키/접두사 삭제, 접두사 재귀 복사 계약과 `InMemoryStorage` 테스트 어댑터, 그리고 공통 값 타입(`ViewportSize`, `StageProgressEntry`, `MilestoneSnapshotRecord`)을 전용 모듈로 분리한다.
  - 프로덕션 `LocalFsStorage`와 테스트 `InMemoryStorage` 두 어댑터가 경로 탈출 방지(`validateVfsPath`, `validateSingleSegmentId`)와 원자적 쓰기 불변식을 동일하게 만족한다(`ADR-0007`, `ADR-0010` 준수).
- **`SaveMigrationRegistry` 도킹 레이아웃 확정 불변식**:
  - `v1 → v2 → v3 → v4` 업캐스트 파이프라인 내에서 레거시 플로팅 레이아웃 여부를 판별해 `DockedWorkbenchLayout`으로 1회 변환을 완결한다.
  - `SaveManifestV4.workbenchLayout`의 정적 타입에서 레거시 플로팅 `WorkbenchLayout`을 제거하고 `DockedWorkbenchLayout`만 허용한다.
  - 하위 호환 안전망으로, 이전에 마이그레이션되어 디스크나 V4 ZIP 안에 플로팅 레이아웃 객체가 들어 있는 `schemaVersion: 4` 매니페스트를 읽을 때도 손상(`corrupt`) 격리하지 않고 `DockedWorkbenchLayout`으로 정규화해 로드한다.
  - 마이그레이션 기록 전 `backups/` 사전 백업 생성, `schemaVersion > 4` 상위 버전 `'future_version'` 격리, 손상 매니페스트 `'corrupt'` 격리, 시나리오 리비전 개정 시 `needs_reverify` 전환 불변식은 100% 그대로 유지한다(`ADR-0010` 준수).
- **테크 트리 ZIP 경로 단일화**:
  - 인게임 테크 트리 ZIP 내보내기는 렌더러에서 직접 ZIP 바이트를 합성하지 않고 활성 세이브를 먼저 플러시한 뒤 브리지의 `exportSaveZip`을 호출해 디스크/저장소 기준의 완전한 V4 ZIP을 내려받는다.
  - 인게임 테크 트리 ZIP 가져오기는 확인 모달 선택(`overwrite` 또는 `new`)에 따라 브리지의 `importSaveZip` 단일 경로만 호출하고 구세대 `importDockedWorkspaceZip` 폴백을 제거한다.
- **레거시 제거 범위 (Deletion & Test Replacement)**:
  - 인앱 플로팅 창 상태 타입과 스냅·언스냅·최대화·8방향 리사이즈·분할선 계산 함수들을 삭제한다.
  - 구세대 단일 파일 `WorkspacePersistence` 클래스와 V3 전용 `exportWorkspaceZip` / `importWorkspaceZip` / `importDockedWorkspaceZip` 함수를 삭제한다(단, `v1~v3` 원본 JSON/ZIP을 읽어 `v4`로 올리는 순수 업캐스트 헬퍼는 `SaveMigrationRegistry` 및 V4 ZIP 임포터의 내부 구현으로 캡슐화한다).
  - 폐기된 플로팅 창 기하 및 V3 클래스 메서드를 직접 호출하던 구형 테스트를 제거하고, `v1~v4` 마이그레이션·스냅샷·ZIP 라운드트립 케이스는 V4 세이브 저장소 Seam 테스트로 완전 대체한다.

## Testing Decisions (테스트 결정사항)

- **검증 기준**: 삭제된 구세대 내부 함수가 아니라, 살아 있는 V4 세이브 저장소 인터페이스와 인게임/홈 화면 ZIP 휴대성 동작을 통해 레거시 `v1~v3` 호환성과 V4 무결성을 검증한다.
- **사전 합의된 테스트 심 (Pre-agreed Test Seams — 사용자 승인 완료)**:
  1. **V4 세이브 디렉토리 저장소 · 마이그레이션 · ZIP 휴대성 공개 인터페이스 심** (`SaveDirectoryStore` + `SaveMigrationRegistry` + 인메모리 및 임시 디렉토리 `LocalFsStorage`):
     - *Catches*: 레거시 `v1~v3` `workspace.json` 자동 전환 및 `v1~v3` ZIP 가져오기 시 플로팅 레이아웃→`DockedWorkbenchLayout` 확정 변환 누락, 기존 플로팅 객체가 섞인 v4 매니페스트 로드 호환 실패, 마이그레이션 전 `backups/` 생성 누락, 상위 버전/손상 세이브 격리 회귀, ZIP 왕복 시 `createdAt`·`files/`·`snapshots/`·`circuits/`·`domains.hardware` 유실.
     - *Misses*: 인게임 테크 트리 오버레이 UI 버튼·확인 모달 이벤트 배선.
  2. **테크 트리 · 세이브 관리 ZIP 통합 UI 심** (최상위 워크벤치 UI + 인메모리 워크스페이스 브리지):
     - *Catches*: 인게임 테크 트리에서 ZIP 내보내기 클릭 시 미저장 변경 플러시 및 저장소 경유 누락, ZIP 가져오기 확인 모달(`현재 세이브에 덮어쓰기` / `새 세이브로 가져오기`) 선택 후 활성 워크스페이스 상태 미반영 회귀.
     - *Misses*: 실제 OS 네이티브 파일 저장/열기 창 동작.
- **참고할 기존 테스트 패턴 (Prior Art)**: 세이브 디렉토리 저장소 테스트, 세이브 마이그레이션 파이프라인 테스트, 세이브 ZIP 휴대성 테스트, 다중 세이브 리포지토리 계약 테스트.

## Out of Scope (범위 제외 사항)

- `schemaVersion: 5` 신설(현재 `CURRENT_SCHEMA_VERSION = 4` 유지)
- 클라우드 세이브 동기화
- 실제 하드웨어 회로 편집기 기능 구현(`circuits/` 및 `domains.hardware` 보존 계약만 검증)

## Further Notes (기타 참고사항)

- **Expand-Contract** 순서로 안전하게 진행한다: 먼저 포트 분리와 마이그레이션 레이아웃 확정을 마치고, 테크 트리 호출부를 V4 브리지로 옮긴 뒤, 마지막 티켓에서 참조가 0건이 된 구세대 플로팅/V3 코드와 구형 테스트를 제거한다.
