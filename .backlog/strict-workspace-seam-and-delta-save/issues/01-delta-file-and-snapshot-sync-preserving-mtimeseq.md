# 01 — mtimeSeq 보존 및 변경분(Delta) 파일·스냅샷 디스크 동기화

**Spec:** [spec.md](../spec.md)

**What to build:** 워크스페이스 서비스와 V4 세이브 디렉토리 저장소의 저장 경로가 호출자의 `PlayerFileRecord.mtimeSeq`를 변조 없이 보존하고, 디스크 동기화 시 실제로 추가·수정·삭제된 `files/*`와 신규 캡처된 `Chapter Certification` `snapshots/*`만 원자적으로 기록하도록 개선한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] 워크스페이스 서비스에 `save`를 호출할 때 전달된 파일별 `mtimeSeq`가 임의로 재발급되지 않고 인메모리 VFS, 반환 스냅샷 DTO, `save.json`의 `domains.firmware.fileMeta`에 그대로 보존된다.
- [ ] 소스 파일과 스냅샷 변경이 없는 레이아웃/진행도 전용 저장 시 `files/*` 및 기존 `snapshots/*`에 대한 `writeTextAtomic` / `deleteKey`가 0회 호출되고 `save.json`과 `saves/index.json`만 갱신된다.
- [ ] 특정 소스 파일 1개만 수정해 저장하면 해당 파일과 매니페스트/인덱스만 원자적으로 기록되고 수정되지 않은 나머지 소스 파일과 기존 인증 스냅샷 파일은 재기록되지 않는다.
- [ ] 파일 추가, 파일 삭제, 신규 `Chapter Certification` 스냅샷 추가 시 해당 변경분이 디스크(`LocalFsStorage` 및 `InMemoryStorage`)에 정확히 반영되고 로드 시 100% 동일하게 복원된다.
- [ ] V4 세이브 저장소 · 워크스페이스 서비스 Delta 저장 심에서 쓰기 횟수 계측 테스트 및 라운드트립 무결성 테스트와 타입체크를 통과한다.
