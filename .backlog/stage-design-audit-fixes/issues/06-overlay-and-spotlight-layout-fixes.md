# 06 — 오버레이 클리핑 및 Stage 0-1 스포트라이트 배치 수정

**Spec:** [spec.md](../spec.md)

**What to build:** `TechTreeOverlay`와 `BuildPipelineOverlay`가 `TitleBar` 및 `Top HUD`와 `StatusBar` 사이에 정확히 배치되어 상단 제목/버튼 클리핑과 하단 워크벤치 띠 노출을 제거하고, `Stage 0-1` `SpotlightOverlay`의 4단계 컷아웃 겹침과 5단계 뷰포트 하단 클리핑(`viewport_clip`)·에디터 컷아웃 과도 가림을 해소한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] `TechTreeOverlay`와 `BuildPipelineOverlay`를 열었을 때 상단 헤더·버튼(`.zip 백업`, `Lab & Code로 돌아가기` 등)이 `Top HUD`에 가려 잘리지 않고, 하단에 워크벤치 띠(`힌트` 등)가 비치지 않는다.
- [ ] `Stage 0-1` `SpotlightOverlay` 4단계에서 말풍선이 `32-bit 비트 배치도` 컷아웃과 겹치지 않는다.
- [ ] `Stage 0-1` `SpotlightOverlay` 5단계에서 말풍선이 뷰포트(`1440x816` 등) 밖으로 클리핑(`viewport_clip`)되지 않으며, 에디터 입력 영역을 가리지 않는 위치에 배치된다.
- [ ] UI 배치/동작 변경 사항이 `docs/ui-glossary.md`에 반영되고 관련 렌더러/레이아웃 테스트가 통과한다.
