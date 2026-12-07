# Spec: 다중 세이브 프로필, 도메인 확장형 디렉토리 저장 구조 및 스키마 마이그레이션 시스템

## Problem Statement (문제 정의)

1. **단일 세이브 제약 및 파괴적 초기화**: 현재 워크스페이스는 단일 파일(`workspace.json`)로만 저장되므로 플레이어가 여러 캠페인이나 `Firmware Module` 리팩토링 실험을 병행할 수 없습니다. 또한 홈 화면의 `새로 시작`이 기존 세이브를 초기화하는 구조여서 다회차 플레이나 실험용 세이브 분리가 불가능합니다.
2. **소스코드 단일 JSON 내장 및 하드웨어(HW) 확장 한계**: 현재는 모든 `.c`/`.h`/`Makefile` 소스코드가 단일 JSON 파일 내부에 문자열로 이스케이프되어 함께 저장됩니다. 이 구조는 세이브 파일 크기가 커질수록 관리성과 가독성이 떨어지며, 추후 회로(HW) 스테이지가 추가될 때 스테이지별 회로도·전역 보드 회로 등 이질적인 도메인 에셋을 깔끔하게 수용하기 어렵습니다.
3. **하드코딩된 스키마 업캐스터와 안전장치 부족**: 현재 `v1 → v2 → v3` 업캐스터가 메모리 내 함수 체인에 머물러 있어, 스키마 변경 시 원본 백업 보존, 앱보다 높은 스키마 버전의 세이브 덮어쓰기 차단, 일부 세이브 손상 시 전체 목록 보호 같은 안전장치가 갖춰져 있지 않습니다.

## Solution (해결 방안)

1. **세이브별 독립 디렉토리 저장 구조 (`saves/<saveId>/`)**:
   - 단일 `workspace.json`을 대체하여 각 세이브를 독립 디렉토리(`saves/<saveId>/`)로 관리합니다.
   - 세이브 메타·진행도·레이아웃·빌드 설정·도메인 확장 메타는 `save.json`에, 플레이어 소스코드(`.c`/`.h`/`Makefile`)는 실제 디렉토리 트리를 유지한 채 `files/`에 분리 저장(`files/`가 소스코드의 단일 진실 원천)하며, `Chapter Certification` 읽기 전용 스냅샷은 `snapshots/<certId>/`에 저장합니다.
   - 추후 회로(HW) 스테이지를 위한 `circuits/` 디렉토리와 `domains.hardware` 메타 슬롯을 예약해 스테이지별 회로 및 전역 보드 회로 모두 수용할 수 있도록 설계합니다.
   - `saves/index.json`에서 최근 활성 세이브(`lastActiveSaveId`)와 세이브 목록 요약 캐시를 관리합니다.
2. **이름 지정 무제한 세이브 프로필 & 스키마 v4**:
   - 플레이어가 원하는 이름으로 세이브를 무제한 생성·불러오기·이름 변경·복제·삭제할 수 있습니다.
   - `activeStageId`를 `save.json` 최상위 메타로 승격해 홈 화면 요약 조회를 단순화하고, `workbenchLayout`은 세이브별 독립 유지를 기본으로 합니다.
3. **선언적 순차 마이그레이션 파이프라인 및 안전장치**:
   - 버전별 `MigrationStep` 레지스트리(`v1 → v2 → v3 → v4 → ...`)와 도메인 서브 마이그레이션, 시나리오 개정 마이그레이션(`needs_reverify`)을 조합한 파이프라인을 구축합니다.
   - 마이그레이션 실행 전 반드시 `backups/`에 원본 백업을 남긴 뒤 신규 포맷을 기록합니다.
   - 첫 실행 시 기존 레거시 `workspace.json`(v1~v3)이 존재하고 `saves/`가 없으면 원본을 백업한 뒤 기본 세이브 프로필로 자동 전환합니다.
   - 앱보다 높은 `schemaVersion` 세이브는 `'future_version'`으로 격리해 덮어쓰기·불러오기를 차단하고, 손상된 세이브는 `'corrupt'`로 격리해 나머지 세이브 목록을 보호합니다.
4. **홈 화면 `세이브 관리` UX & v1~v4 ZIP 호환성**:
   - 홈 화면에서 `이어하기(최근 세이브)`, `새로 시작(기존 세이브를 지우지 않고 새 세이브 프로필 생성)`, `세이브 관리(목록·불러오기·이름 변경·복제·삭제·세이브별 ZIP 내보내기·ZIP에서 새 세이브로 가져오기)`를 제공합니다.
   - 워크벤치 내에서는 활성 세이브에 자동 저장하며, 홈 화면 복귀 또는 세이브 전환 시 디바운스 저장 플러시·`Virtual MCU` 시뮬레이션 정지·보조 창 닫기·빌드 캐시 초기화를 수행합니다.
   - `.zip` 내보내기/가져오기는 `v1~v4` 포맷을 모두 지원하며, 인게임 테크 트리의 ZIP 가져오기 시에도 현재 세이브 덮어쓰기 전 확인(또는 새 세이브로 가져오기 선택) 모달을 제공합니다.

## User Stories (사용자 스토리)

1. As a 재방문 플레이어, I want 홈 화면의 `▶ 이어하기`를 눌러 직전에 플레이하던 세이브의 테크 트리(`activeStageId`)로 바로 복귀하고 싶다, so that 다중 세이브가 도입되어도 기존처럼 한 번의 클릭으로 즉시 플레이를 이어갈 수 있다.
2. As a 여러 설계 방향을 실험하려는 플레이어, I want 홈 화면에서 `새로 시작`을 눌렀을 때 기존 세이브를 초기화하지 않고 새 이름의 세이브 프로필을 만들어 시작하고 싶다, so that 이전 `Firmware Module` 구현을 잃지 않고 새로운 접근법을 시험할 수 있다.
3. As a 플레이어, I want 홈 화면의 `세이브 관리`에서 내가 만든 세이브들의 진행 요약(스테이지, 클리어 수, 최신 `Chapter Certification`, 수정 시각)을 보고 불러오기·이름 변경·복제·삭제를 수행하고 싶다, so that 여러 세이브를 목적별로 깔끔하게 관리할 수 있다.
4. As a 고급 플레이어 또는 백업 사용자, I want 각 세이브 디렉토리의 `files/` 아래에 실제 `.c`/`.h`/`Makefile` 파일이 분리 저장되길 원한다, so that 소스코드가 JSON 문자열 속에 묻히지 않고 구조가 명확하며 추후 회로 파일(`circuits/`)과도 자연스럽게 공존할 수 있다.
5. As a 기존 버전 사용자, I want 앱 업데이트 후 첫 실행 시 기존의 `workspace.json`(v1~v3)이 원본 백업과 함께 새 다중 세이브 구조(v4)의 기본 세이브로 자동 전환되길 원한다, so that 별도 수작업 없이 기존 코드와 스테이지 클리어 기록을 그대로 이어서 사용할 수 있다.
6. As a 플레이어, I want 스키마 마이그레이션이 실행되기 전에 항상 원본 백업이 먼저 생성되길 원한다, so that 예상치 못한 오류가 발생해도 이전 버전의 세이브 데이터를 복구할 수 있다.
7. As a 플레이어, I want 현재 앱보다 상위 버전의 세이브나 일부 손상된 세이브가 있더라도 앱 전체가 크래시되지 않고 해당 세이브만 경고 상태로 격리되며 덮어쓰기가 차단되길 원한다, so that 상위 버전 데이터 손실을 막고 다른 정상 세이브는 안전하게 플레이할 수 있다.
8. As a 백업·공유 사용자, I want `세이브 관리`에서 특정 세이브를 `.zip`으로 내보내거나 `.zip` 파일을 새 세이브 프로필로 가져오고 싶다(v1~v4 ZIP 모두 호환), so that 세이브를 안전하게 보관하거나 다른 환경으로 옮길 수 있다.
9. As a 인게임 플레이어, I want 테크 트리에서 `.zip` 가져오기를 실행할 때 현재 세이브를 덮어쓸지, 새 세이브로 가져올지 확인받고 싶다, so that 실수로 현재 작업 중인 세이브를 덮어쓰는 사고를 방지할 수 있다.

## Implementation Decisions (구현 결정사항)

1. **디렉토리 기반 저장소 추상화 확장**:
   - 기존 단일 파일 읽기/쓰기만 제공하던 저장소 계약(`StorageBackend`)에 디렉토리 단위 목록 조회, 파일/디렉토리 삭제, 재귀 복사(복제 및 백업용) 연산을 추가합니다.
   - 인메모리 저장소와 로컬 파일시스템 저장소가 동일한 경로 탈출 검증(Path Traversal 방지)과 원자적 파일 쓰기(임시 파일 후 rename) 계약을 따르도록 유지합니다.

2. **세이브별 디렉토리 레이아웃 및 `SaveManifestV4` 스키마 (설계 합의 확정 형태)**:
   ```text
   userData/workspace/
   ├── saves/
   │   ├── index.json                  # { lastActiveSaveId, saves: Record<saveId, SaveIndexEntry> }
   │   └── <saveId>/
   │       ├── save.json               # SaveManifestV4
   │       ├── files/                  # SW 소스코드 단일 진실 원천 (src/..., include/..., Makefile)
   │       ├── circuits/               # (추후 HW 확장 예약) 스테이지별/전역 회로도 파일
   │       └── snapshots/
   │           └── <certId>/
   │               ├── files/          # Chapter Certification 읽기 전용 소스 스냅샷
   │               └── circuits/       # (추후 HW 스냅샷 확장 예약)
   └── backups/
       └── <backupId>/                 # 마이그레이션 전 원본 백업 (레거시 workspace.json 또는 vN 세이브)
   ```
   ```ts
   export interface SaveManifestV4 {
     schemaVersion: 4;
     id: string;
     name: string;
     createdAt: string;
     updatedAt: string;
     activeStageId: string;
     stageProgress: Record<string, StageProgressEntry>;
     milestoneSnapshots: Record<string, {
       certId: string;
       capturedAt: string;
       filesPath: string;      // e.g. "snapshots/ch1-cert/files"
       circuitsPath?: string;  // 추후 HW 스냅샷 예약
     }>;
     workbenchLayout: WorkbenchLayout | DockedWorkbenchLayout;
     domains: {
       firmware: {
         schemaVersion: 1;
         buildConfig?: BuildConfiguration;
         fileMeta: Record<string, { mtimeSeq: number }>;
       };
       hardware?: {
         schemaVersion: number;
         boardCircuitPath?: string;
         stageCircuits?: Record<string, { path: string; rev?: number }>;
       };
     };
   }
   ```
   - **단일 진실 원천(SSOT) 불변식**: SW 소스코드 내용은 `saves/<saveId>/files/`의 실제 파일이 유일한 진실 원천이며, `save.json`에는 파일 본문을 중복 저장하지 않습니다(`domains.firmware.fileMeta`에 `mtimeSeq`만 보관). `.i`, `.o`, `.elf` 빌드 아티팩트는 영속화·스냅샷·ZIP 내보내기에서 제외합니다.
   - **스테이지 정보 승격**: `activeStageId`는 `save.json` 최상위에 저장하고 `workbenchLayout.activeStageId`와 동기화합니다. `workbenchLayout`은 세이브별로 독립 유지합니다.

3. **선언적 순차 마이그레이션 파이프라인 및 안전장치 불변식**:
   - 각 버전 전환을 선언적 단계(`MigrationStep`: `fromVersion`, `toVersion`, `migrate`)로 레지스트리에 등록하고, `v1 → v2 → v3 → v4 → ...` 순차 실행 후 도메인별 서브 마이그레이션 및 기존 `applyScenarioRevisionMigration`(시나리오 개정 시 `cleared` → `needs_reverify`)을 적용합니다.
   - **사전 백업 불변식**: 레거시 `workspace.json` 또는 구버전 `save.json`을 새 버전으로 전환해 디스크에 기록하기 전, 반드시 `backups/` 아래에 원본 파일/디렉토리 백업을 원자적으로 완료해야 합니다.
   - **레거시 `workspace.json` 자동 전환**: 앱 부팅(또는 세이브 목록/로드) 시 `saves/`가 없고 기존 `workspace.json`이 존재하면, 원본을 `backups/`에 백업한 뒤 기본 세이브(예: `"기본 세이브"`) 디렉토리(`v4`)로 자동 마이그레이션하고 `saves/index.json`의 `lastActiveSaveId`로 등록합니다.
   - **상위 버전 보호**: `schemaVersion > CURRENT_SCHEMA_VERSION`인 세이브는 상태를 `'future_version'`으로 분류해 불러오기·저장·마이그레이션·덮어쓰기를 모두 차단합니다.
   - **손상 격리**: JSON 파싱 실패, 필수 필드 누락, `save.json` 유실 등 손상이 감지된 세이브는 상태를 `'corrupt'`로 격리해 오류 메시지와 함께 목록에 표시(삭제 또는 백업 확인 가능)하되, 다른 정상 세이브의 목록 조회와 플레이에는 영향을 주지 않습니다.

4. **다중 세이브 리포지토리 & IPC 브리지 계약**:
   - IPC 채널 및 브리지 API는 세이브 목록 조회(`listSaves`), 새 세이브 생성(`createSave`), 특정 세이브 로드(`loadSave`), 활성 세이브 저장(`saveWorkspace`), 이름 변경(`renameSave`), 복제(`duplicateSave`), 삭제(`deleteSave`), ZIP 내보내기/가져오기(`exportSaveZip`, `importSaveZip`)를 제공합니다.
   - 기존 `loadWorkspace` 호출은 `lastActiveSaveId`(없으면 첫 정상 세이브, 세이브가 전혀 없으면 `hasSavedWorkspace: false`)를 로드하도록 하위 호환을 유지합니다.
   - 세이브 전환 또는 생성 시 워크스페이스 서비스는 기존 인메모리 VFS와 증분 `BuildPipeline` 캐시(`IncrementalBuildCache`)를 완전히 초기화하여 세이브 간 코드·오브젝트 파일 교차 오염을 차단합니다.

5. **홈 화면 `세이브 관리` UX & 안전한 세션 전환 불변식**:
   - 홈 화면은 `이어하기`(최근 정상 세이브 요약 표시, 없으면 비활성화), `새로 시작`(이름 입력 또는 기본 이름으로 새 세이브 생성 후 테크 트리 `0-1` 진입 — 기존 세이브 비파괴), `세이브 관리`(모달 열기), `종료` 버튼을 제공합니다.
   - `세이브 관리` 모달에서는 세이브별 카드(이름, 활성 배지, 스테이지/클리어 수/`Chapter Certification` 요약, 최종 수정 시각, 상태 배지)와 액션(불러오기, 이름 변경, 복제, 삭제 확인, ZIP 내보내기, ZIP에서 새 세이브로 가져오기)을 제공합니다. `'future_version'` 및 `'corrupt'` 세이브는 불러오기·복제·이름 변경을 비활성화하고 경고 안내를 표시합니다(삭제는 허용).
   - 워크벤치에서 홈 화면으로 복귀하거나 다른 세이브를 불러올 때: 대기 중인 디바운스 자동 저장 즉시 플러시 → `Virtual MCU` 시뮬레이션 정지 → 열린 모든 보조 창 닫기 → 활성 세이브 전환 순서로 정리합니다.

6. **ZIP 포맷 v1~v4 호환성 & 인게임 안전 가져오기**:
   - ZIP 내보내기는 `.chargecraft/save.json`(`SaveManifestV4` 호환 메타), `files/`(또는 루트 호환 소스 경로), `snapshots/`, 예약된 `circuits/`를 포함합니다.
   - ZIP 가져오기는 `v1~v3` 레거시 ZIP(`.chargecraft/save.json`이 `SaveEnvelopeV1~V3`인 경우)과 `v4` ZIP을 모두 마이그레이션 파이프라인을 거쳐 `SaveManifestV4`로 정규화합니다. 상위 버전(`schemaVersion > 4`) ZIP은 오류를 반환하고 가져오기를 거부합니다.
   - 인게임 테크 트리의 ZIP 가져오기는 즉시 덮어쓰지 않고 확인 모달(`현재 세이브에 덮어쓰기` / `새 세이브로 가져오기` / `취소`)을 제공해 작업 유실을 방지합니다.

7. **아키텍처 및 UI 용어 사전 준수**:
   - 단일 지속 프로젝트 및 2계층 채점 경계(ADR-0002), 오버레이 VFS 영속화(ADR-0006), Electron 데스크톱 전용 구조(ADR-0007), 도킹 워크벤치 및 보조 창 단일 소유권(ADR-0008)을 준수하며, 다중 세이브 디렉토리 구조 및 마이그레이션 파이프라인에 관한 새 ADR을 작성합니다.
   - 새로 추가·변경되는 홈 화면, `세이브 관리` 모달, 상태 배지, ZIP 가져오기 확인 모달을 UI 용어 사전에 동기화합니다.

## Testing Decisions (테스트 결정사항)

- **검증 기준**: 내부 구현 세부가 아니라 플레이어 및 상위 계층 관점에서 관찰 가능한 디스크 구조, 마이그레이션 무결성, 백업 생성, 손상/상위 버전 격리, 다중 세이브 전환·격리, 홈 화면/모달 상호작용을 TDD(Red-Green-Refactor)와 격리된 인메모리/임시 디렉토리 환경에서 검증합니다.
- **사전 합의된 테스트 심 (Pre-agreed Seams)**:
  1. **디렉토리 저장소 · 마이그레이션 파이프라인 심** (`StorageBackend` + 마이그레이션 레지스트리 + 레거시 전환 공개 API, 인메모리 및 임시 디렉토리 로컬 FS):
     - *Catches*: `v1 → v2 → v3 → v4` 순차 업캐스트 데이터 손실, 레거시 `workspace.json` 자동 전환 실패, 마이그레이션 전 원본 백업 누락, 상위 버전(`schemaVersion > 4`) 덮어쓰기 허용 버그, 손상 JSON으로 인한 전체 목록 로드 크래시, `files/` 단일 진실 원천 및 경로 탈출 검증 회귀, 예약된 `circuits/`·`domains.hardware` 메타 보존 누락.
     - *Misses*: IPC 직렬화 경계 및 React UI 렌더링/모달 상호작용.
  2. **다중 세이브 리포지토리 · IPC 브리지 계약 심** (`WorkspaceBridgeApi` / 워크스페이스 서비스 / IPC 핸들러 공개 인터페이스):
     - *Catches*: 세이브 생성·불러오기·이름 변경·복제·삭제·전환 시 `index.json`과 개별 세이브 디렉토리 간 불일치, `lastActiveSaveId` 갱신 누락, 활성 세이브 전환 시 빌드 캐시·VFS 교차 오염, `v1~v4` ZIP 내보내기/가져오기 라운드트립 손상.
     - *Misses*: 홈 화면 및 테크 트리 버튼/모달 포커스·키보드 이벤트 동작.
  3. **홈 화면 세이브 관리 · 워크벤치 세션 통합 UI 심** (`App` 및 `WorkbenchShell` 공개 인터페이스 + 인메모리 `WorkspaceBridgeApi`, Testing Library / jsdom):
     - *Catches*: 홈 화면 `이어하기`(최근 세이브 요약)·`새로 시작`(비파괴 새 세이브 생성)·`세이브 관리` 모달 CRUD(불러오기/이름 변경/복제/삭제 확인/ZIP 가져오기·내보내기) 흐름 오류, 상위 버전/손상 세이브 경고 표시 및 불러오기 차단 누락, 세이브 전환 시 미저장 편집 플러시·시뮬레이션 정지·보조 창 닫기 누락, 테크 트리 ZIP 가져오기 확인 분기 오류.
     - *Misses*: 실제 Electron 네이티브 파일 다이얼로그 및 OS 파일시스템 락 동작.
- **참고할 기존 테스트 패턴 (Prior Art)**:
  - 기존 워크스페이스 영속성·스냅샷·ZIP 단위/통합 테스트, 홈 화면 런칭 및 초기화 워크플로 통합 테스트, IPC 브리지 계약 테스트.

## Out of Scope (범위 제외 사항)

- 실제 회로(HW) 에디터 UI, 회로 시뮬레이터 및 회로 채점 시나리오 구현 (이번 스펙에서는 `circuits/` 디렉토리 및 `domains.hardware` 저장·마이그레이션·ZIP 확장 슬롯까지만 구축)
- 클라우드 동기화(Steam Cloud, Google Drive 등) 및 계정 연동
- 워크벤치 상단 타이틀바 드롭다운을 통한 인게임 즉시 세이브 전환 UI
- 앱 실행 중 OS 파일시스템 외부 변경 감시(`fs.watch`)를 통한 실시간 핫 리로드 (세이브 로드 시점 반영으로 한정)

## Further Notes (기타 참고사항)

- 프로젝트 에이전트 규칙의 TDD(Red-Green-Refactor), 격리된 테스트 환경(인메모리 및 임시 디렉토리), `docs/ui-glossary.md` 및 ADR 동기화 원칙을 엄격히 준수합니다.
