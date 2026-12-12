# 02 — 인게임 테크 트리 ZIP 내보내기·가져오기 V4 저장소 단일화

**Spec:** [spec.md](../spec.md)

**What to build:** 인게임 테크 트리 오버레이의 ZIP 내보내기와 가져오기(`현재 세이브에 덮어쓰기` / `새 세이브로 가져오기`)가 렌더러 내 수동 매니페스트 조립이나 구세대 V3 ZIP 함수를 우회 호출하지 않고, 홈 화면 세이브 관리와 동일하게 워크스페이스 브리지의 V4 세이브 저장소(`exportSaveZip` / `importSaveZip`)만 통과하도록 일원화한다.

**Blocked by:** `01-extract-storage-port-and-enforce-strict-docked-v4-manifest`

**Status:** ready-for-agent

- [ ] 인게임 테크 트리에서 ZIP 내보내기 실행 시 대기 중인 미저장 편집이 먼저 플러시된 뒤 브리지의 `exportSaveZip`을 통해 세이브의 원본 `createdAt`, `files/`, `snapshots/`, 예약된 `circuits/` 및 `domains.hardware` 메타가 100% 보존된 V4 ZIP이 생성된다.
- [ ] 인게임 테크 트리에서 `v1~v4` ZIP 가져오기 실행 시 확인 모달의 `현재 세이브에 덮어쓰기`와 `새 세이브로 가져오기` 모두 브리지의 `importSaveZip` 단일 경로를 통해 동작하며 구세대 `importDockedWorkspaceZip` 폴백이 제거된다.
- [ ] 상위 버전(`schemaVersion > 4`) 또는 손상된 ZIP 가져오기 거부 시 기존 세이브 데이터가 훼손되지 않고 에러 안내가 정상 동작한다.
- [ ] 테크 트리 · 세이브 관리 ZIP 통합 UI 심 및 V4 ZIP 휴대성 심에서 메타 보존과 덮어쓰기/새 세이브 가져오기 시나리오 테스트 및 타입체크를 통과한다.
