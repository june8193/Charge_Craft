# 04 — v1~v4 호환 ZIP 내보내기/가져오기 및 안전한 인게임 가져오기 UX

**Spec:** [spec.md](../spec.md)

**What to build:** `.zip` 아카이브 내보내기/가져오기 계층을 `SaveManifestV4` 포맷(`files/`, `snapshots/`, 예약된 `circuits/` 및 `domains.hardware` 포함)으로 확장하고, `v1~v4` 모든 버전의 ZIP 파일을 선언적 마이그레이션 파이프라인을 거쳐 가져올 수 있도록 통합한다. 또한 홈 화면 `세이브 관리` 모달에서 세이브별 ZIP 내보내기 및 `ZIP에서 새 세이브로 가져오기`를 제공하고, 인게임 테크 트리의 ZIP 가져오기 시에는 즉시 덮어쓰기 대신 확인 모달(`현재 세이브에 덮어쓰기` / `새 세이브로 가져오기` / `취소`)을 제공하며 상위 버전 ZIP은 안전하게 거부한다.

**Blocked by:** `02-multi-save-repository-and-ipc-contract`, `03-home-screen-save-manager-and-switching-ui`

**Status:** ready-for-agent

- [ ] `v4` ZIP 내보내기가 세이브의 소스 파일(`files/`), `Chapter Certification` 스냅샷(`snapshots/`), 예약된 회로 데이터(`circuits/` 및 `domains.hardware`), `.chargecraft/save.json` 메타데이터를 포함하고 `.i`/`.o`/`.elf` 빌드 아티팩트는 제외한다.
- [ ] ZIP 가져오기가 `v1`, `v2`, `v3`, `v4` 포맷을 모두 마이그레이션 파이프라인으로 업캐스트하여 `SaveManifestV4` 및 시나리오 개정 상태(`needs_reverify`)로 정상 복원하며, 앱보다 높은 `schemaVersion` ZIP은 오류를 반환하고 가져오기를 차단한다.
- [ ] 홈 화면 `세이브 관리` 모달에서 특정 세이브를 `.zip`으로 내보내거나 `.zip` 파일을 선택해 새 세이브 프로필로 가져와 목록에 추가할 수 있다.
- [ ] 인게임 테크 트리에서 `.zip` 가져오기를 실행하면 확인 모달이 열려 `현재 세이브에 덮어쓰기`, `새 세이브로 가져오기`, `취소` 중 선택할 수 있으며, `새 세이브로 가져오기` 선택 시 새 세이브가 생성·활성화되어 테크 트리로 반영된다.
- [ ] ZIP 내보내기/가져오기 계약 테스트와 홈 화면·테크 트리 UI 통합 테스트가 TDD로 작성되어 모두 통과한다.
