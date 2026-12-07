# 02 — 단색 SVG 아이콘 전면 교체 및 A2 상단 HUD 세그먼트 탭 정돈

**Spec:** [spec.md](../spec.md)

**What to build:** 워크벤치 전반의 OS 기본 컬러 이모지를 `1.5px` 스트로크 단색 SVG 아이콘으로 통일하고, 상단 HUD 모드 전환 바를 대괄호·번호 없는 `A2` 세그먼트 컨트롤(`단색 아이콘 + 텍스트`) 및 패널 분할 SVG 토글로 개편해 데스크톱 엔지니어링 툴다운 크롬을 완성한다.

**Blocked by:** 01-css-token-unification-and-dark-scrollbars

**Status:** ready-for-agent

- [ ] 좌측 액티비티 바(`Explorer`, `Briefing`, `Docs & Help`), 상단 HUD, 잠금 슬롯(`Build Pipeline`, `Makefile`, `Oscilloscope`, `UART0`, `-O2`), 스포트라이트 재개 버튼, 문서 복사·읽는 법 버튼, 진단 퀵픽스, 테크 트리 보너스 배지의 OS 컬러 이모지가 일관된 `1.5px` 스트로크 단색 SVG 아이콘(`aria-hidden="true"`)으로 교체된다.
- [ ] 상단 HUD 모드 전환 바가 `A2` 스타일(대괄호 및 `01·02·03` 번호 없이 단색 SVG 아이콘 + `Lab & Code` / `Build Pipeline` / `Tech Tree & Cert`)의 세그먼트 컨트롤로 동작하며, 잠금 해제 전 `Build Pipeline`은 단색 자물쇠 SVG와 비활성(`disabled`) 상태를 유지한다.
- [ ] 상단 HUD 우측 패널 토글(`Left`, `Bottom`, `Right`)이 단색 패널 분할 SVG 아이콘과 함께 표시되며 기존 토글 및 레이아웃 영속화 동작을 유지한다.
- [ ] 변경된 라벨/아이콘에 맞춰 기존 렌더러 통합 테스트(`WorkbenchShell` 사전 합의 심 포함)가 갱신되고, 타입체크 및 전체 단위 테스트가 통과한다.
