# 01 — 루트 docs 기본 폴더, memo.md 자동 시드 및 탐색기 CRUD 지원

**Spec:** [spec.md](../spec.md)

**What to build:** 탐색기 루트에 기본 보호 폴더 `docs`와 초기 설계 메모 `docs/memo.md`가 자동 생성·표시되고, 플레이어가 `docs/` 하위에서 `.md` 파일과 임의 깊이 하위 폴더를 생성·이름변경·삭제·드래그 이동할 수 있으며 C 빌드 파이프라인에는 간섭하지 않도록 E2E 경로를 구축한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] 루트 기본 보호 폴더에 `docs`를 추가하여 탐색기 루트에 `docs`, `include`, `src`가 상시 표시되고 `docs` 폴더 자체의 삭제·이름변경·이동은 차단된다.
- [ ] 초기 `docs/memo.md` 템플릿(사용 안내, 체크리스트, 기본 `flowchart TD` Mermaid 다이어그램 예시 포함)을 정의하고, 신규 세이브 생성 및 `docs/` 하위 파일이 없는 기존 세이브 로드 시 자동 시드한다.
- [ ] 사용자가 `docs/memo.md`를 이름변경하거나 다른 `.md` 파일만 남긴 뒤 세이브를 재로드할 때 `docs/memo.md`가 중복 생성되지 않는다.
- [ ] 경로 검증에서 `docs/` 하위에는 `.md` 파일만 허용(타 확장자 차단)하고 `src/`·`include/` 하위는 기존 `.c`/`.h` 규칙을 유지하며, 새 `.md` 파일 생성 시 파일명 기반 제목을 초기 내용으로 부여한다.
- [ ] `docs/` 하위 폴더 생성·이름변경·삭제 및 `docs/` 내부 드래그 이동을 허용하고, `docs/` ↔ `src/`·`include/` 간 교차 드래그 이동은 명확한 에러 메시지와 함께 차단한다.
- [ ] `.md` 파일이 `BuildConfig`의 컴파일·링크 대상에 포함되지 않음을 보장하고, 탐색기 및 에디터 탭/보조 창 헤더에 `.md` 전용 SVG 아이콘을 표시한다.
- [ ] 경로 검증, 세이브 시드, 탐색기 트리/CRUD 단위 테스트를 TDD(Red-Green-Refactor)로 작성하고 모두 통과시킨다.
