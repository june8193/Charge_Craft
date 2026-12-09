# 03 — 레퍼런스 검색 및 에디터 내 Peek 오버레이 (Shift+F12)

**Spec:** [spec.md](../spec.md)

**What to build:** 주석·문자열 리터럴을 제외한 워크스페이스 전체 레퍼런스 검색(`definition`/`declaration`/`reference` 역할 구분)과 에디터 내 Peek 오버레이(`Shift+F12`, 우클릭 `레퍼런스 찾기`, 별도 선언부가 없는 단일 정의 위치에서 `F12`/`Ctrl+클릭` 폴백)를 구현해 키보드(`↑`/`↓`/`Enter`/`Esc`) 및 클릭으로 참조 위치로 이동할 수 있게 한다.

**Blocked by:** `02-c-symbol-indexer-and-go-to-definition`

**Status:** ready-for-agent

- [ ] 주석(`//`, `/* */`)과 문자열/문자 리터럴 내부를 제외하고 전체 플레이어 파일(및 공개 시스템 헤더 정의)에서 정확한 식별자 레퍼런스를 수집하며 `definition`/`declaration`/`reference` 역할을 태깅한다.
- [ ] `Shift+F12`, 우클릭 `레퍼런스 찾기 (Shift+F12)`, 또는 별도 선언부가 없는 단일 정의 위치에서의 정의 이동 실행 시 에디터 내 레퍼런스 Peek 오버레이가 열린다.
- [ ] Peek 오버레이에 심볼명, 총 참조 건수, 파일별 그룹, 역할 배지(`def`/`decl`/`ref`), 줄 번호, 매치 하이라이트 코드 미리보기가 표시된다.
- [ ] `↑`/`↓`로 항목을 탐색하고 `Enter` 또는 항목 클릭 시 해당 파일·줄로 점프 후 오버레이가 닫히며, `Esc` 또는 닫기 버튼으로 닫힌다.
- [ ] UI 용어 사전(`docs/ui-glossary.md`)에 레퍼런스 Peek 오버레이를 반영하고 타입체크 및 단위/통합 테스트를 통과한다.
