# 01 — GPIO 데이터시트 16핀 범용 스펙 분리 · 보드 핀 배정 딥링크 · 4개 레지스터 정적 비트 배치도

**Spec:** [spec.md](../spec.md)

**What to build:**
`Virtual MCU Datasheet`의 GPIO 섹션을 보드 부품명(`CONTACTOR_COIL`, `STATUS_LED`, `FAULT_LED`, `CONTACTOR_AUX`)이 제거된 순수 16핀 범용 GPIO 포트(`31:16 RESERVED` + `15:0 DIR[15:0]` / `OUT[15:0]` / `IN[15:0]`, `BSRR` `31:16 BR[15:0]` / `15:0 BS[15:0]`) 스펙으로 개편합니다. 실제 회로 연결 정보는 `Testbed I/O 및 핀 배정` 섹션으로 역할을 분리하여 GPIO 문서 본문에서 원클릭으로 이동하는 딥링크 버튼과 심볼 인덱스 매핑을 제공하고, GPIO의 4개 레지스터(`DIR`, `OUT`, `IN`, `BSRR`) 하단 시각 다이어그램을 클릭 토글과 동적 코드 생성 줄이 없는 1줄 정적 32비트 비트 배치도로 전환합니다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

## Acceptance Criteria

- [ ] GPIO 매뉴얼 섹션의 요약, 본문, 코드 예제 라벨, `DIR`/`OUT`/`IN`/`BSRR` 레지스터 표(`Field` 및 `Description`)에 보드 부품명(`CONTACTOR_COIL`, `STATUS_LED`, `FAULT_LED`, `CONTACTOR_AUX`)이 포함되지 않고, `DIR`/`OUT`/`IN`이 `31:16 RESERVED` + `15:0 DIR[15:0]` / `OUT[15:0]` / `IN[15:0]` 16핀 범용 구조로 정의됩니다.
- [ ] GPIO 매뉴얼 본문에서 `Testbed I/O 및 핀 배정` 섹션을 바로 열 수 있는 딥링크 버튼이 제공되어 클릭 시 에디터 문서 탭이 해당 섹션으로 전환됩니다.
- [ ] 소스 코드 심볼 해석에서 `GPIO` 및 `GPIO->DIR`/`OUT`/`IN`/`BSRR`은 GPIO 데이터시트로, 보드 배선 심볼(`CONTACTOR_COIL`, `STATUS_LED`, `FAULT_LED`, `CONTACTOR_AUX`)은 `Testbed I/O 및 핀 배정` 섹션으로 해석됩니다.
- [ ] GPIO 섹션의 `DIR`, `OUT`, `IN`, `BSRR` 4개 레지스터 카드 하단에 모두 정적 32비트 비트 배치도(`DIR`/`OUT`/`IN`: `31:16 RESERVED` | `15:3 <REG>[15:3]` | `Bit 2` | `Bit 1` | `Bit 0`, `BSRR`: `31:16 BR[15:0] (Bit Reset)` | `15:0 BS[15:0] (Bit Set)`)가 렌더링되며, 클릭 토글 버튼과 동적 Hex/C 스니펫 출력줄이 제거됩니다.
- [ ] Stage `0-1` 스포트라이트 워크스루 4단계에서 `DIR` 비트 배치도 타겟 하이라이트 및 좌·우 분할 보기가 회귀 없이 정상 동작합니다.
- [ ] 사전 합의된 `CurriculumRegistry` / `ManualSymbolIndex` 및 `WorkbenchShell` 테스트 심 기반 TDD 테스트가 모두 통과합니다.
