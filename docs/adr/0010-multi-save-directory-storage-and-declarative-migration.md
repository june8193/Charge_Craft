# 다중 세이브 디렉토리 저장 구조(`files/` SSOT·`circuits/` 확장 슬롯) 및 선언적 마이그레이션 파이프라인

Status: accepted

`Charge Craft`의 영속화 아키텍처를 [ADR-0006](./0006-two-worker-deep-modules-and-overlay-vfs-persistence.md)의 단일 `workspace.json` 파일 저장 방식에서 **세이브별 독립 디렉토리 저장 구조(`saves/<saveId>/`, `SaveManifestV4`, `CURRENT_SCHEMA_VERSION = 4`) + `files/` 소스코드 단일 진실 원천(SSOT) + `circuits/`·`domains.hardware` 확장 슬롯 + 선언적 순차 마이그레이션 파이프라인(`SaveMigrationRegistry`)**으로 전환한다. 이를 통해 이름 지정 무제한 다중 세이브 프로필, 비파괴적 새 세이브 시작, 추후 회로(HW) 스테이지 수용, 마이그레이션 사전 백업 및 상위 버전·손상 세이브 격리를 보장한다.

## Considered Options

- **단일 `workspace.json` 유지 + 다중 파일 슬롯(`workspace-1.json` 등) 추가 (기각)**: 모든 `.c`/`.h`/`Makefile` 소스코드를 JSON 문자열로 이스케이프해 단일 파일에 내장하는 구조가 그대로 남아 파일 크기 비대화와 가독성 저하가 계속되고, 추후 회로도(`circuits/`) 등 이질적인 도메인 에셋을 스테이지별·전역 단위로 분리 저장하기 어렵다.
- **SQLite 등 임베디드 DB로 세이브 일괄 통합 (기각)**: 플레이어 소스코드와 마일스톤 스냅샷을 OS 파일시스템 디렉토리 트리로 직접 관찰·백업하기 어렵고, 순수 TypeScript `StorageBackend` 추상화 및 인메모리 단위 테스트와의 대칭성이 깨진다.
- **세이브별 디렉토리(`saves/<saveId>/`) + `files/` SSOT + `circuits/` 예약 + 선언적 마이그레이션·사전 백업·격리 정책 (채택)**:
  - **디렉토리 레이아웃**: `saves/index.json`(`SaveIndex`: `lastActiveSaveId`, `SaveIndexEntry` 요약 맵) 아래 각 세이브를 `saves/<saveId>/` 디렉토리로 분리한다. 세이브 내부는 `save.json`(`SaveManifestV4`), `files/`(SW 소스코드), `circuits/`(추후 HW 회로도 예약), `snapshots/<certId>/{files,circuits}`(`Chapter Certification` 읽기 전용 스냅샷)로 구성한다.
  - **`files/` 단일 진실 원천(SSOT)**: 플레이어 소스코드(`.c`/`.h`/`Makefile`)는 `saves/<saveId>/files/`의 실제 파일이 유일한 진실 원천이며, `save.json`에는 파일 본문을 중복 저장하지 않고 `domains.firmware.fileMeta`의 `mtimeSeq`만 기록한다. `.i`/`.o`/`.elf` 빌드 아티팩트는 영속화·스냅샷·ZIP 내보내기에서 계속 제외한다.
  - **HW 도메인 확장 슬롯**: `SaveManifestV4.domains.hardware`(`HardwareDomainState`: `schemaVersion`, `boardCircuitPath`, `stageCircuits`)와 `circuits/` 디렉토리 및 `MilestoneSnapshotManifestEntry.circuitsPath`를 스키마 수준에서 예약해 추후 회로(HW) 스테이지가 도입되어도 기존 세이브 구조를 파괴하지 않고 수용한다.
  - **선언적 마이그레이션 파이프라인**: `SaveMigrationRegistry`가 `MigrationStep`(`fromVersion`, `toVersion`, `migrate`)을 등록받아 `v1 → v2 → v3 → v4` 순차 업캐스트와 `applyScenarioRevisionMigration`(시나리오 개정 시 `cleared` → `needs_reverify`)을 일관되게 실행한다. 첫 실행 시 `saves/`가 없고 레거시 `workspace.json`(v1~v3)이 존재하면 기본 세이브(`default` / `기본 세이브`) 디렉토리로 자동 전환한다.
  - **사전 백업 및 격리 불변식**: 마이그레이션 기록 전 반드시 `backups/<backupId>/` 아래에 원본 파일/디렉토리 백업을 원자적으로 생성한다. `schemaVersion > 4`인 세이브는 `'future_version'`으로 격리해 로드·저장·마이그레이션·덮어쓰기를 차단하고, JSON 파싱 실패나 필수 필드 누락 세이브는 `'corrupt'`로 격리해 다른 정상 세이브 목록과 플레이를 보호한다.

## Consequences

- **저장소 추상화 및 보안 불변식**: `StorageBackend`는 디렉토리 단위 목록 조회·삭제·재귀 복사를 지원해야 하며, `LocalFsStorage`와 인메모리 구현 모두 경로 탈출 검증(`validateVfsPath`, `validateSingleSegmentId`)과 임시 파일 후 `rename` 기반 원자적 파일 쓰기를 준수해야 한다.
- **세션 격리 및 안전한 화면 전환**: `WorkspaceService`와 렌더러(`useSaveManager`, `WorkbenchShell`)는 세이브 생성·불러오기·전환 시 인메모리 VFS, 증분 `BuildPipeline` 캐시(`IncrementalBuildCache`), `SimulationSession`, 열린 보조 창(`closeAllAuxiliaryWindows`) 및 디바운스 저장 타이머를 완전히 정리·초기화해 세이브 간 교차 오염을 차단한다.
- **`v1~v4` ZIP 휴대성 및 인게임 덮어쓰기 가드**: `ZipArchive`는 `.chargecraft/save.json` + `files/` + `snapshots/` + `circuits/` 구조의 `v4` ZIP 내보내기를 제공하고, `v1~v3` 레거시 ZIP 가져오기도 `SaveMigrationRegistry`를 거쳐 `SaveManifestV4`로 정규화한다(상위 버전 ZIP은 거부). 인게임 테크 트리에서의 ZIP 가져오기는 확인 모달(`현재 세이브에 덮어쓰기` / `새 세이브로 가져오기` / `취소`)을 거쳐 의도치 않은 덮어쓰기를 방지한다.
