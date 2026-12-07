# 01 — 디렉토리 기반 저장소 추상화, v4 도메인 확장 스키마 및 선언적 마이그레이션 파이프라인

**Spec:** [spec.md](../spec.md)

**What to build:** 기존 단일 JSON 저장소 계약을 디렉토리 단위 연산(목록 조회, 삭제, 재귀 복사/백업)을 지원하는 저장소 추상화로 확장하고, 세이브별 디렉토리(`saves/<saveId>/save.json`, `files/`, 예약 `circuits/`, `snapshots/<certId>/`)와 `SaveManifestV4` 스키마(`activeStageId` 승격, `domains.firmware` 및 예약 `domains.hardware`)를 구현한다. 또한 `v1 → v2 → v3 → v4` 선언적 순차 마이그레이션 레지스트리, 마이그레이션 직전 `backups/` 자동 원본 백업, 기존 레거시 `workspace.json` 자동 전환, 앱보다 높은 `schemaVersion` 덮어쓰기 차단(`future_version`), 손상 세이브 격리(`corrupt`)까지 종단간(저장소-마이그레이션 계층)으로 완성한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] 인메모리 저장소와 로컬 파일시스템 저장소 모두에서 키 목록 조회, 파일/디렉토리 삭제, 재귀 복사(복제·백업용)와 기존 경로 탈출 방지·원자적 쓰기 계약이 동일하게 동작한다.
- [ ] `SaveManifestV4`가 `id`, `name`, `createdAt`, `updatedAt`, `activeStageId`, `stageProgress`, `milestoneSnapshots`, `workbenchLayout`, `domains.firmware`(빌드 설정·`fileMeta`) 및 예약된 `domains.hardware` 슬롯을 포함하며, SW 소스코드 내용은 `files/` 디렉토리만을 단일 진실 원천으로 저장하고 `.i`/`.o`/`.elf` 아티팩트는 제외한다.
- [ ] 선언적 마이그레이션 레지스트리가 `v1 → v2 → v3 → v4` 순차 업캐스트와 기존 시나리오 개정 마이그레이션(`needs_reverify`)을 모두 수행하며, 마이그레이션 기록 전 반드시 `backups/` 아래에 원본 백업을 생성한다.
- [ ] `saves/`가 없는 상태에서 레거시 `workspace.json`(v1~v3)이 감지되면 원본을 `backups/`에 백업한 뒤 기본 세이브 프로필(`saves/<saveId>/`)과 `saves/index.json`으로 자동 마이그레이션한다.
- [ ] `schemaVersion`이 현재 앱 지원 버전보다 큰 세이브는 `'future_version'`으로, JSON 파싱 실패 또는 필수 메타 손상 세이브는 `'corrupt'`로 격리되어 쓰기·덮어쓰기가 차단되며 다른 정상 세이브의 로드에는 영향을 주지 않는다.
- [ ] 사전 합의된 **디렉토리 저장소 · 마이그레이션 파이프라인 심** 테스트가 인메모리 및 임시 디렉토리 환경에서 TDD로 작성되어 모두 통과한다.
