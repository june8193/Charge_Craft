# 02 — 마크다운 위지윅(기본) 및 Raw 2모드 에디터 구현

**Spec:** [spec.md](../spec.md)

**Blocked by:** 01-docs-folder-and-memo-seed

**What to build:** `.md` 파일 탭을 열면 기본 `위지윅` 모드의 Tiptap v3 기반 리치 마크다운 에디터가 열리고, 상단 서식 툴바(제목·인라인 서식·목록·체크리스트·인용·표 편집) 및 `Raw`(마크다운 구문 강조) 모드와 손실 없이 양방향 전환되는 에디터를 구축한다.

**Status:** ready-for-agent

- [ ] Tiptap v3(`@tiptap/core`, `@tiptap/pm`, `@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/markdown`, `@tiptap/extension-code-block`, `@tiptap/extension-list`, `@tiptap/extension-table`) 및 `@codemirror/lang-markdown` 의존성을 추가한다.
- [ ] `.md` 파일 전용 래퍼 컴포넌트(`MarkdownFileEditor`)를 구현해 상단에 `[위지윅 | Raw]` 모드 전환 세그먼트 컨트롤을 제공하고 기본 모드를 `위지윅`으로 설정한다.
- [ ] `위지윅` 에디터 상단에 서식 툴바(`H1`, `H2`, `H3`, `굵게`, `기울임`, `인라인 코드`, `코드 블록`, `글머리 목록`, `번호 목록`, `체크리스트`, `인용`, `표 삽입`)와 표 내부 커서 시 행/열 추가·삭제 서브 툴바를 제공한다.
- [ ] `위지윅` ↔ `Raw` 전환 및 외부 `value` 갱신 시 `lastEmittedMarkdown` 비교로 무한 업데이트 루프를 방지하고, 마크다운 내용을 손실 없이 동기화한다.
- [ ] `Raw` 모드에서는 CodeMirror 마크다운 구문 강조를 적용하고 C 전용 기능(브레이크포인트 거터, 심볼 호버/정의 이동/자동완성, 빌드 진단 밑줄)을 비활성화하며, `readOnly` 상태에서는 위지윅/Raw 모두 편집을 잠근다.
- [ ] Charge Craft 다크 테마(`--cc-*`)에 맞는 위지윅·툴바·표·체크리스트 스타일을 적용하고 `docs/ui-glossary.md`를 갱신하며, TDD 컴포넌트 테스트를 모두 통과시킨다.
