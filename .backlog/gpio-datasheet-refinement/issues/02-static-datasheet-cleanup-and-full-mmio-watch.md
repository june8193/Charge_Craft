# 02 — 데이터시트 Live 표시 전면 제거 · Watch & MMIO 전 주변장치 확장 · UI 용어집 갱신

**Spec:** [spec.md](../spec.md)

**What to build:**
`Reference Manual`의 모든 주변장치 레지스터 카드에서 실시간 시뮬레이션(`Live`) 헤더 값, 테이블 `Live` 열, 활성 비트필드 행 하이라이트를 완전히 제거하여 데이터시트를 순수 정적 하드웨어 스펙 문서로 정리합니다. 동시에 실시간 레지스터 및 스냅샷 커서 조회를 전담하는 하단 `Watch & MMIO` 패널에 누락되어 있던 `UART0`, `ADC0`, `TIM0`, `EXTI`, `WDT` 레지스터·비트필드를 모두 추가하고, `GPIO` 워치 비트 표기를 범용 핀 번호(`P8`, `P2`, `P1`, `P0` 등)로 통일하며, UI 용어집을 최신화합니다.

**Blocked by:** 01-generic-gpio-datasheet-and-static-bit-layout

**Status:** ready-for-agent

## Acceptance Criteria

- [ ] 시뮬레이션 실행·일시정지·`Verify` 직후 등 어떤 상태에서도 `Reference Manual`의 모든 레지스터 카드 헤더와 비트필드 테이블에 `Live` 값, `Live` 컬럼, 활성 비트필드 행 하이라이트가 렌더링되지 않습니다.
- [ ] 매뉴얼 본문 뷰에서 더 이상 사용하지 않는 실시간 레지스터 prop 전달 경로가 정리되며, Markdown 전체 복사 기능과 접이식 「데이터시트 읽는 법」 가이드는 기존과 동일하게 동작합니다.
- [ ] 하단 `Watch & MMIO` 패널에서 기존 `SYS`, `GPIO`, `IRQ_CTRL`에 더해 `UART0`(`SR`), `ADC0`(`CR`, `SR`, `DR`), `TIM0`(`CR`, `PSC`, `ARR`, `CCR`, `SR`, `IER`, `CNT`), `EXTI`(`CR`, `SR`, `IER`), `WDT`(`PR`, `RLR`, `SR`) 레지스터의 32비트 Hex 값과 주요 비트필드 활성 상태가 실시간 및 오실로스코프 스냅샷 커서 시점에 맞춰 표시됩니다.
- [ ] `Watch & MMIO` 패널의 `GPIO->DIR`, `GPIO->OUT`, `GPIO->IN` 비트필드 라벨이 보드 부품명(`COIL`, `STATUS`, `FAULT`, `AUX`) 대신 범용 핀 식별자(`P8`, `P2`, `P1`, `P0` 등)로 표시됩니다.
- [ ] UI 용어집의 매뉴얼 본문 뷰 및 워치 · MMIO 패널 설명이 변경된 정적 데이터시트·정적 비트 배치도·확장된 MMIO 워치 구성과 일치하도록 갱신됩니다.
- [ ] 사전 합의된 `WorkbenchShell` 통합 UI 심 기반 TDD 테스트 및 전체 테스트 스위트가 회귀 없이 통과합니다.
