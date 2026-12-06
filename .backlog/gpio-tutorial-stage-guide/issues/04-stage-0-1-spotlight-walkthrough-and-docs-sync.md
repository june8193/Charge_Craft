# 04 — Stage `0-1` 스포트라이트 워크스루 및 `docs/ui-glossary.md` 동기화

**Spec:** [spec.md](../spec.md)

**What to build:**
Stage `0-1` 진입 시 나머지 화면을 어둡게 가리고 지금 클릭·확인할 대상 UI 요소만 밝게 비추며 말풍선으로 안내하는 5단계 스포트라이트(Spotlight) 워크스루 오버레이(`1. GPIO 데이터시트 열기` → `2. 데이터시트 Pin 1 확인` → `3. 에디터 Pin 1 코드 2줄 작성` → `4. Sandbox Run으로 LED 점등 확인` → `5. Verify로 자동 채점 통과 및 Stage 1-1 해금`)를 구현합니다. `← 이전`, `투어 숨기기`, `🔦 스포트라이트 가이드 다시 켜기`를 지원하고 Stage `1-1` 이상에서는 자동 표시되지 않도록 하며, 이번 UI 개선 전체를 `docs/ui-glossary.md`에 최신화합니다.

**Blocked by:** 01-stage-0-1-curriculum-verify-and-transition, 02-datasheet-reading-guide-visualizer-and-c-syntax, 03-testbed-control-groups-and-mini-guide

**Status:** ready-for-agent

## Acceptance Criteria

- [ ] Stage `0-1` 진입 시 스포트라이트 워크스루가 활성화되어 현재 단계의 대상 요소만 밝은 컷아웃으로 강조하고 나머지 영역을 딤 처리하며, 대상 요소의 실제 클릭 또는 완료 상태에 따라 다음 단계(5단계)로 자동 전이합니다.
- [ ] 스포트라이트 말풍선에서 `← 이전` 단계 이동과 `투어 숨기기`가 동작하며, 숨긴 뒤에는 상단에서 `🔦 스포트라이트 가이드 다시 켜기` 버튼으로 투어를 재개할 수 있습니다.
- [ ] Stage `0-1` 이외의 스테이지(`1-1` 이상)에서는 스포트라이트 오버레이가 자동 표시되지 않습니다.
- [ ] `docs/ui-glossary.md`에 Stage `0-1` 스포트라이트 워크스루, Testbed 그룹 분리 및 `? 사용법`, 데이터시트 읽는 법·32비트 비트 다이어그램, 브리핑 C 문법 바로가기 용어와 인터랙션 상태가 최신화됩니다.
- [ ] `WorkbenchShell` 통합 테스트 심을 통한 Stage `0-1` E2E 워크스루 및 숨기기/재개 TDD 테스트가 모두 통과합니다.
