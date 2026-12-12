# 03 — Mermaid 인라인 다이어그램 렌더링 및 인터랙티브 편집 블록 구현

**Spec:** [spec.md](../spec.md)

**Blocked by:** 02-markdown-wysiwyg-and-raw-editor

**What to build:** 위지윅 에디터 내에서 ` ```mermaid ` 코드 블록을 다크 테마 인라인 다이어그램으로 실시간 렌더링하고, `Mermaid 삽입` 버튼, `코드 편집`/`코드 숨기기` 토글, 줌/팬/높이 조절, 문법 오류 시 직전 유효 SVG 유지 및 오류 안내 기능을 완성한다.

**Status:** ready-for-agent

- [ ] `mermaid` v12 동적 import, 직렬 렌더 큐, FNV-1a 해시 기반 LRU 캐시, 동시 요청 중복 제거, `securityLevel: 'strict'` + `DOMPurify` SVG sanitize를 수행하는 `createMermaidRenderer`를 구현한다(목 드라이버 주입 가능).
- [ ] 위지윅 툴바에 `Mermaid 삽입` 버튼을 추가해 커서 위치에 기본 `flowchart TD` Mermaid 코드 블록을 삽입한다.
- [ ] 커스텀 코드 블록 NodeView(`MarkdownCodeBlockNodeView`)를 구현해 `language === 'mermaid'`일 때 상단 헤더(`코드 편집`/`코드 숨기기` 토글 + 줌 컨트롤), 접이식 소스 편집 영역, 하단 `MermaidDiagramView`를 렌더링하고, 일반 코드 블록에서도 언어 전환으로 `mermaid` 뷰와 상호 전환할 수 있게 한다.
- [ ] 250ms 디바운스 렌더링, 문법 오류 시 직전 유효 SVG를 유지한 인라인 오류 배너 표시(유효 SVG가 없을 때는 폴백 오류 박스 표시)를 구현한다.
- [ ] 줌(`0.4x~3.0x`, 버튼 및 `Ctrl+휠`), 드래그 팬, 뷰 리셋(`100%`), 하단 리사이즈 핸들(`140px~760px` 드래그·키보드·더블클릭 초기화)을 구현한다.
- [ ] Charge Craft 다크 테마 Mermaid 스타일을 적용하고 `docs/ui-glossary.md`를 갱신하며, 렌더러(캐시·동시성·XSS sanitize·오류 격리) 및 NodeView TDD 테스트를 모두 통과시킨다.
