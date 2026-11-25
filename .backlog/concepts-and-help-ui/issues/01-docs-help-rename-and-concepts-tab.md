# 01 — `Docs & Help` 리네이밍 및 `Concepts & Help` 탭·Ch1~Ch5 용어집

**Spec:** [spec.md](../spec.md)

**What to build:**
기존 통합 매뉴얼 창과 하단 런처의 명칭을 `Docs & Help` / `Docs & Reference Manual`로 개편하고, Ch 1~Ch 5 핵심 용어가 수록된 4번째 탭 `Concepts & Help`(순차 해금, `현재 스테이지 핵심`/`전체` 필터, 4탭 통합 검색, 5-섹션 상세 카드, 관련 기술 문서 딥링크)를 E2E로 동작하게 구현합니다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

## Acceptance Criteria

- [ ] 하단 도구 런처 바 버튼 라벨이 `Docs & Help`로 변경되고, 플로팅 창 제목이 `Docs & Reference Manual`로 표시됩니다.
- [ ] `Docs & Reference Manual` 창에 기존 3개 탭(`Virtual MCU Datasheet`, `IEC 61851-1 & Testbed Spec`, `C & Build Guide`) 외에 4번째 탭 `Concepts & Help`가 추가됩니다.
- [ ] Ch 1~Ch 5 전 스테이지 핵심 용어(Stage 1-1 핵심 용어 `MMIO`, `mcu.h`, `HAL`, `GPIO`, `volatile`, `BSRR`, `RMW`, `비트 마스킹`, `EVSE`, `컨택터 코일`, `HardFault`, `Flash`, `SRAM`, `레지스터` 등 포함)가 데이터로 등록되며, 스테이지 진행도에 따라 순차 해금(`🔒` 잠금 표시)됩니다.
- [ ] `Concepts & Help` 탭에서 `현재 스테이지 핵심` / `전체` 필터 전환이 동작하고, 상단 검색 입력창이 4개 탭 전체를 통합 검색하여 선택 시 해당 탭·섹션/용어로 이동합니다.
- [ ] 각 용어 상세 카드에 `한 줄 요약`, `쉬운 비유`, `Charge Craft에서는?`, `간단 예시`, `관련 기술 문서 열기` 링크가 렌더링되며, 링크 클릭 시 관련 기술 문서 탭·섹션으로 즉시 이동합니다.
- [ ] 기존 `Datasheet` / `Reference Manual (Datasheet)` 문자열을 참조하던 테스트들이 새 명칭에 맞게 갱신되고, `CurriculumRegistry` 및 `WorkbenchShell` 테스트 심 기반 TDD 테스트가 모두 통과합니다.
