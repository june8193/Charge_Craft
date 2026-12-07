# 02 — 다중 세이브 리포지토리, 세션 격리 및 IPC 브리지 계약

**Spec:** [spec.md](../spec.md)

**What to build:** `saves/index.json`(`lastActiveSaveId` 및 세이브 메타 목록)과 개별 세이브 디렉토리를 조율하는 다중 세이브 리포지토리를 구축하고, 워크스페이스 서비스 · Electron IPC 채널 · preload 브리지 · 인메모리 브리지에 다중 세이브 CRUD 계약(`listSaves`, `createSave`, `loadSave`, `renameSave`, `duplicateSave`, `deleteSave`)을 추가한다. 기존 `loadWorkspace`·`saveWorkspace`는 활성 세이브 및 `lastActiveSaveId`를 대상으로 하위 호환을 유지하며, 세이브 전환·생성 시 인메모리 VFS와 증분 `BuildPipeline` 캐시를 완전히 초기화해 세이브 간 교차 오염을 차단한다.

**Blocked by:** `01-directory-storage-and-v4-schema-migration`

**Status:** ready-for-agent

- [ ] `listSaves` 호출 시 정상 세이브의 요약 정보(이름, `activeStageId`, 클리어 수, 최신 `Chapter Certification` 라벨, 수정 시각, 활성 여부)와 함께 `'future_version'`·`'corrupt'` 세이브도 격리된 경고 상태로 안전하게 반환된다.
- [ ] `createSave`가 이름 지정(또는 기본 이름)으로 `Stage 0-1` 초기 스타터 파일, 빈 `stageProgress`/`milestoneSnapshots`, 기본 도킹 레이아웃을 가진 새 세이브 디렉토리를 생성하고 `lastActiveSaveId`를 갱신한다.
- [ ] `loadSave`가 지정한 세이브의 `files/`·`snapshots/`·`save.json`을 로드하여 활성 세이브로 전환하고, 이전 세이브의 인메모리 VFS와 증분 `BuildPipeline` 캐시를 완전히 초기화한다(상위 버전·손상 세이브 로드 시도는 거부한다).
- [ ] `renameSave`, `duplicateSave`(파일·스냅샷·회로 예약 디렉토리 포함 새 ID로 복제), `deleteSave`(디렉토리 삭제 및 활성 세이브 삭제 시 `lastActiveSaveId` 재선택)가 `saves/index.json`과 디스크 상태를 일관되게 유지한다.
- [ ] `saveWorkspace`가 현재 활성 세이브의 `files/`, `snapshots/<certId>/`, `save.json`만 원자적으로 갱신하며 다른 세이브 디렉토리에 영향을 주지 않는다.
- [ ] 기존 `loadWorkspace`가 `lastActiveSaveId`가 가리키는 최근 정상 세이브를 로드하고, 세이브가 하나도 없을 때는 `hasSavedWorkspace: false`를 반환해 기존 워크벤치/테스트와 하위 호환된다.
- [ ] 사전 합의된 **다중 세이브 리포지토리 · IPC 브리지 계약 심** 테스트가 TDD로 작성되어 모두 통과한다.
