# 01 — 에디터 연결형 탭 UI · Pretendard 타이포그래피 · 파일/문서 아이콘 및 말줄임 적용

**Spec:** [spec.md](../spec.md)

**What to build:** 메인 도킹 에디터(`PaneWorkspace`)의 탭 바를 에디터 연결형(Style A)으로 개편하고, 탭 폰트를 `Pretendard Variable` (`--cc-font-ui`, `12.5px`)로 통일하며, 파일(`.c`/`.h`/`Makefile`/일반)·`Reference Manual` 문서 구분 순수 벡터 SVG 아이콘, `1줄 고정 + 210px 말줄임`, 라벨·닫기 버튼 통합 호버 및 비활성 탭 호버/포커스 시 단색 `close` SVG 닫기 버튼 노출을 엔드투엔드로 구현·검증한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] 코드 파일 탭과 `Reference Manual` 문서·개념 탭 라벨이 모두 `--cc-font-ui` (`Pretendard Variable`, `12.5px`, `letter-spacing: -0.01em`)로 렌더링되어 한글·영문 혼용 제목에서 고정폭 폰트 폴백 이질감이 사라진다.
- [ ] 탭 라벨에 `white-space: nowrap`, `max-width: 210px`, `overflow: hidden`, `text-overflow: ellipsis`가 적용되어 긴 문서 제목도 2줄로 줄바꿈되지 않고 1줄 말줄임(`...`)으로 표시되며, 호버 시 `title` 속성으로 전체 제목을 확인할 수 있고 다중 탭 초과 시 가로 스크롤이 동작한다.
- [ ] 각 탭 라벨 앞쪽에 파일 유형(`c-source`, `header`, `makefile`, `generic`) 및 문서(`doc`)를 구분하는 `aria-hidden="true"` 순수 벡터 `<path>` SVG 아이콘이 렌더링되며, `<text>` 노드를 사용하지 않아 탭 버튼과 활성 파일 식별자의 `textContent`가 기존 파일 경로/제목 그대로 유지된다.
- [ ] 탭 바(`36px`)가 에디터 연결형(Style A)으로 스타일링되어 활성 탭이 상단 `2px` 스틸블루 액센트 라인과 함께 에디터 본문 배경(`--cc-code-bg`)으로 바닥 경계선 없이 이어지고(`overflow-x: auto` 클리핑 없음), 비활성 탭 사이는 은은한 세로 헤어라인으로 구분된다.
- [ ] 탭 닫기 버튼이 단색 `close` SVG 아이콘으로 교체되고 라벨·닫기 버튼이 단일 탭 컨테이너 호버로 함께 하이라이트되며, 비활성 탭의 닫기 버튼은 평소 숨겨졌다가 호버/포커스 시(활성 탭은 상시) 표시된다.
- [ ] 기존 탭 전환, 미저장(`●`) 표시, 탭 닫기, 드래그 앤 드롭 순서 변경·분할·새 창 분리, 우클릭 컨텍스트 메뉴, CSS 토큰 무결성(`120ms` 트랜지션 및 `:active` `translateY(1px)` 포함) 테스트와 타입체크가 모두 통과한다.
