# 03 — 진단 에러 카드 인라인 용어 연동 및 UI·도메인 문서 동기화

**Spec:** [spec.md](../spec.md)

**What to build:**
진단 드로어(`DiagnosticsDrawer`)의 `Auto-Error / Diag` 카드 설명 텍스트에 인라인 용어 툴팁·클릭 팝오버·`Concepts & Help` 딥링크를 적용하고, 변경된 UI 명칭·레이아웃·인터랙션을 `docs/ui-glossary.md`와 `GLOSSARY.md`에 최신화합니다.

**Blocked by:** 02-inline-term-popover-in-briefing-and-docs

**Status:** ready-for-agent

## Acceptance Criteria

- [ ] 진단 드로어의 `Auto-Error / Diag` 탭 에러 카드 설명에 해금된 용어(예: `MMIO`, `HardFault`, `volatile`, `mcu.h` 등)가 문단/카드당 첫 등장 기준으로 점선 밑줄 강조됩니다.
- [ ] 진단 카드 내 강조 용어에서도 호버 요약 툴팁, 클릭 고정 팝오버, `Concepts & Help에서 자세히 보기` 및 `관련 기술 문서 →` 딥링크가 동일하게 동작합니다.
- [ ] `docs/ui-glossary.md`의 ASCII 레이아웃 맵, 런처/매뉴얼 창 표, 미션 브리핑 표, 인라인 용어 도움말 인터랙션 설명이 실제 구현(`Docs & Help`, `Docs & Reference Manual`, `Concepts & Help`)과 일치하도록 갱신됩니다.
- [ ] `GLOSSARY.md`의 `Reference Manual` UI 약칭 표기가 `Docs & Help`로 갱신됩니다.
- [ ] 전체 테스트 스위트 및 TypeScript 타입체크가 오류 없이 통과합니다.
