# 02 — 2패인 분할 포커스 액센트 구분 · 보조 창 헤더 아이콘/폰트 통일 및 UI 용어 사전 갱신

**Spec:** [spec.md](../spec.md)

**What to build:** 좌·우 2패인 분할 에디터에서 활성 패인과 비활성 패인의 활성 탭 상단 액센트 및 텍스트 명도를 차등화해 포커스 패인을 직관적으로 구분하게 하고, 새 창으로 분리된 `보조 창 뷰 (AuxiliaryWindowView)` 헤더에도 동일한 `Pretendard Variable` (`--cc-font-ui`, `12.5px`) 타이포그래피와 대상별(`file` / `doc` / `scope`) 구분 벡터 SVG 아이콘을 적용하며, 변경된 탭 바·보조 창 UI 사양을 `docs/ui-glossary.md`에 동기화한다.

**Blocked by:** `01-seamless-editor-tabs-typography-and-icons`

**Status:** ready-for-agent

- [ ] 좌·우 2패인 분할 상태에서 포커스된 패인(`is-active-pane`)의 활성 탭은 스틸블루 상단 `2px` 액센트(`--cc-accent-border`)와 밝은 텍스트(`--cc-text-strong`)를 유지하고, 비활성 패인(`:not(.is-active-pane)`)의 활성 탭은 상단 라인(`--cc-border-strong`)과 라벨 텍스트(`--cc-text`)가 톤다운되어 현재 포커스 패인을 즉시 구분할 수 있다.
- [ ] `보조 창 뷰 (AuxiliaryWindowView)` 헤더 타이틀이 `--cc-font-ui` (`12.5px`)로 통일되어 한글 `Reference Manual` 문서를 새 창으로 분리했을 때도 메인 탭과 동일한 타이포그래피로 표시된다.
- [ ] `AuxiliaryWindowView` 헤더 타이틀 앞에 분리 대상(`file` / `doc` / `scope`)에 대응하는 순수 벡터 SVG 아이콘이 표시되며, 기존 타이틀 텍스트 식별자(`aux-editor-title`)의 문자열과 실시간 동기화·메인 복귀 동작이 100% 유지된다.
- [ ] `docs/ui-glossary.md`의 `에디터 상단 바 (Tab Bar)` 및 `보조 창 뷰 (AuxiliaryWindowView)` 항목에 파일/문서/오실로스코프 구분 SVG 아이콘, 1줄 말줄임, 닫기 버튼 호버 노출, 2패인 포커스 구분 사양이 최신화된다.
- [ ] 렌더러 통합 테스트, 보조 창 테스트, CSS 토큰 무결성 테스트 및 타입체크가 모두 통과한다.
