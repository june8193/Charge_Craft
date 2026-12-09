# 05 — 전체 파일 텍스트 검색 사이드바 (Search View / Ctrl+Shift+F)

**Spec:** [spec.md](../spec.md)

**What to build:** 왼쪽 액티비티 바에 `Search` 뷰(`Explorer` → `Search` → `Briefing` → `Docs & Help`)와 `Ctrl+Shift+F` 단축키를 추가하고, 플레이어 VFS 파일 대상 전체 텍스트 검색(검색 전용, `Aa`/`\b`/`.*` 토글, 잘못된 정규식 안전 처리, 매치 상한, 파일별 접이식 결과 그룹, 매치 하이라이트, 클릭 점프)을 제공한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] `LeftSidebarView`에 `'search'`를 추가하고 왼쪽 액티비티 바(`Explorer` → `Search` → `Briefing` → `Docs & Help`)와 `Ctrl+Shift+F` 단축키로 `Search` 뷰를 열어 검색 입력창에 자동 포커스한다.
- [ ] 검색은 플레이어 VFS 파일(`src/`, `include/`, `Makefile`)만 대상으로 하며 공개 시스템 헤더 및 내부 채점 파일은 제외한다.
- [ ] 대소문자 구분(`Aa`), 단어 단위(`\b`), 정규식(`.*`) 토글을 지원하고, 잘못된 정규식 입력 시 예외 없이 인라인 오류 안내를 표시한다.
- [ ] 결과 상한(총 500건 / 파일당 100건)을 준수하며 결과 요약(`N results in M files`), 접이식 파일별 그룹, 매치 하이라이트를 렌더링한다.
- [ ] 검색 결과 행 클릭 시 해당 파일 탭을 열고 매치 줄·열로 점프한다.
- [ ] UI 용어 사전(`docs/ui-glossary.md`)에 액티비티 바 `Search` 및 `SearchSidebar`를 반영하고 타입체크 및 단위/통합 테스트를 통과한다.
