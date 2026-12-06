# 02 — 데이터시트 읽는 법 · GPIO 32비트 시각 다이어그램 · C 문법 가이드

**Spec:** [spec.md](../spec.md)

**What to build:**
`Docs & Reference Manual`의 레지스터 섹션 상단에 접이식 「데이터시트 읽는 법」 4항목 가이드와 테이블 컬럼 헤더 툴팁을 추가하고, `GPIO` 데이터시트(`DIR`·`OUT`) 아래에 클릭으로 비트를 토글해 16진수 값과 C 코드를 실시간 확인하는 인터랙티브 32비트 다이어그램 및 C 코드 예제를 제공합니다. 또한 `Docs & Help`(`C & Build Guide` 탭)에 `0-1`/`1-1`부터 해금되는 스테이지 필수 C 문법 입문 섹션을 추가하고, `MissionBriefingPanel`에서 GPIO 데이터시트 및 필수 C 문법 가이드로 즉시 이동할 수 있는 바로가기 버튼을 E2E 구현합니다.

**Blocked by:** 01-stage-0-1-curriculum-verify-and-transition

**Status:** ready-for-agent

## Acceptance Criteria

- [ ] 레지스터 명세가 포함된 매뉴얼 섹션 상단에 접이식 「데이터시트 읽는 법」 4항목(주소+오프셋 및 `_` 제거 규칙, `Access`, `Reset`, `Bits 31..0`)이 렌더링되고, 레지스터 테이블 컬럼 헤더에 설명 툴팁(`title`)이 표시됩니다.
- [ ] `GPIO` 섹션(`mcu-gpio`)의 `DIR` 및 `OUT` 레지스터 카드 아래에 32비트 시각 비트 바(`31:9 RESERVED`, `8 AUX`, `7:3 예비`, 클릭 가능한 `Bit 2 FAULT`, `Bit 1 STATUS`, `Bit 0 COIL`)가 렌더링되며, 비트 클릭 시 0/1 토글과 함께 16진수 값 및 대응 C 코드 스니펫이 실시간 갱신됩니다.
- [ ] `mcu-gpio` 섹션에 포인터 기반 기본 C 코드 예제가 추가됩니다.
- [ ] `Docs & Help`(`C & Build Guide` 탭)에 `0-1`/`1-1`부터 해금되는 임베디드 C 기초 문법 섹션(포인터 역참조 `volatile uint32_t *`, 16진수 표기, 시프트 `1u << n`, 비트 마스킹 `|=`, `&= ~`)이 등록되고 통합 검색으로 찾을 수 있습니다.
- [ ] `MissionBriefingPanel`에 GPIO 데이터시트 바로가기 및 이 스테이지 필수 C 문법 가이드 바로가기 버튼이 추가되어 클릭 시 `Docs & Help`의 해당 탭·섹션이 즉시 열립니다.
- [ ] `CurriculumRegistry` 및 `WorkbenchShell` 테스트 심 기반 TDD 테스트가 모두 통과합니다.
