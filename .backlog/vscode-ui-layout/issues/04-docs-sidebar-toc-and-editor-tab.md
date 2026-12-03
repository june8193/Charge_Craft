# 04 — `Docs & Help` 사이드바 목차 및 에디터 문서 탭 통합

**Spec:** [spec.md](../spec.md)

**What to build:** 왼쪽 사이드바의 `Docs & Help` 뷰에는 4탭 전환(`Datasheet`, `IEC 61851-1`, `C & Build`, `Concepts & Help`), 통합 검색 입력창, 목차(TOC) 목록만 표시하고, 항목을 클릭하거나 브리핑·진단 카드·`InlineConceptText` 팝오버에서 딥링크를 클릭하면 중앙 에디터 영역에 전용 문서 탭을 열어 코드와 나란히 열람할 수 있게 한다.

**Blocked by:** 03-multi-tab-split-editor-and-tab-dnd

**Status:** ready-for-agent

- [ ] 왼쪽 사이드바 `Docs & Help` 뷰에서 4개 매뉴얼 탭 전환, 통합 키워드 검색, `현재 스테이지 핵심`/`전체` 필터 및 잠금 항목 표시가 동작한다.
- [ ] 사이드바 목차 항목 클릭, `Briefing`의 `해당 매뉴얼 열기`, 진단 카드의 매뉴얼 링크, `InlineConceptText` 팝오버 딥링크가 모두 중앙 에디터의 문서 탭을 열거나 해당 섹션으로 포커스한다.
- [ ] 에디터 문서 탭은 기술 문서 본문, 실시간 MMIO 레지스터 카드(`Live: 0x...`), 5-섹션 개념 설명 카드를 정상 렌더링하며, 분할 패인을 통해 C 코드와 나란히 볼 수 있다.
- [ ] 문서 탭 상태(열린 문서 탭, 활성 탭)가 `WorkbenchLayout` 영속성에 저장·복원된다.
- [ ] `WorkbenchShell` + `createInMemoryWorkspaceBridge` 심에서 사이드바 목차 검색·딥링크·에디터 문서 탭 열람 테스트가 통과한다.
