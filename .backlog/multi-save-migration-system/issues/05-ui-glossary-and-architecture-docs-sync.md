# 05 — UI 용어 사전 및 아키텍처 결정 문서(ADR) 동기화

**Spec:** [spec.md](../spec.md)

**What to build:** 다중 세이브 프로필 관리와 디렉토리 기반 저장/마이그레이션 시스템 도입으로 변경된 UI 컨트롤·모달·상태 라벨을 `docs/ui-glossary.md`에 최신화하고, `docs/adr/`에 세이브별 디렉토리 저장 구조(`files/` 단일 진실 원천, `circuits/` 도메인 확장 슬롯) 및 선언적 마이그레이션 파이프라인 결정을 기록하는 새 ADR을 작성한 뒤, 전체 타입체크와 테스트 스위트 통과를 검증한다.

**Blocked by:** `03-home-screen-save-manager-and-switching-ui`, `04-multi-save-zip-portability-and-safe-import`

**Status:** ready-for-agent

- [ ] UI 용어 사전에 홈 화면 `새로 시작`(새 세이브 생성 모달), `세이브 관리` 모달(세이브 카드, 이름 변경, 복제, 삭제 확인, `future_version`/`corrupt` 경고 상태, ZIP 내보내기/가져오기), 인게임 테크 트리 ZIP 가져오기 확인 모달의 표준 용어와 코드 매핑이 누락 없이 반영된다.
- [ ] `docs/adr/`에 다중 세이브 디렉토리 아키텍처, `files/` 단일 진실 원천, `circuits/`·`domains.hardware` 확장 구조, 선언적 마이그레이션 파이프라인 및 백업·격리 정책을 다루는 새 ADR 문서가 프로젝트 ADR 형식에 맞춰 추가된다.
- [ ] 전체 타입체크와 단위/통합 테스트 스위트가 오류 없이 모두 통과한다.
