# Spec: GPIO 데이터시트 범용 스펙 분리 · 정적 레퍼런스 정비 · Watch & MMIO 통합

## Problem Statement (문제 정의)

`Reference Manual`(`Docs & Help`)의 `Virtual MCU Datasheet`를 열람하는 플레이어가 다음 세 가지 혼란을 겪고 있습니다.

1. **MCU 스펙과 보드 회로 배선의 혼재**: 범용 마이크로컨트롤러 스펙이어야 할 GPIO 레지스터 표(`DIR`, `OUT`, `IN`)의 `Field`와 설명, 그리고 하단 32비트 다이어그램에 특정 `Testbed` 회로 부품명(`CONTACTOR_COIL`, `STATUS_LED`, `FAULT_LED`, `CONTACTOR_AUX`)이 직접 박혀 있습니다. 향후 스테이지나 확장 회로에서 핀에 연결되는 부품이 달라질 수 있음에도 칩 레지스터 자체가 특정 부품 전용인 것처럼 오해하게 만듭니다.
2. **정적 데이터시트 내 `Live` 값 혼입으로 인한 판독 혼란**: 고정된 하드웨어 규격 문서인 데이터시트 레지스터 헤더와 비트필드 표에 시뮬레이터 스냅샷의 실시간(`Live`) 값이 함께 렌더링됩니다. 특히 `Verification Scenario` 실행 직후에는 채점 하네스가 비트 보존(RMW) 검증을 위해 주입한 임의 패턴(`0x0000a5f2` 등)이 `Reset: 0x0000_0000` 바로 옆에 다른 표기 포맷으로 남아, 초기값과 스펙의 의미를 파악하기 어렵게 만듭니다.
3. **특정 비트만 토글되는 반쪽 인터랙티브 다이어그램과 워치 패널 누락**: GPIO 하단 32비트 시각 다이어그램에서 하위 3개 비트(Bit 0~2)만 클릭 토글되어 나머지 핀은 제어할 수 없는 것처럼 혼란을 주며, 정작 실시간 레지스터 관찰을 전담해야 할 하단 `Watch & MMIO` 패널에는 `SYS`, `GPIO`, `IRQ_CTRL`만 등록되어 있고 `UART0`, `ADC0`, `TIM0`, `EXTI`, `WDT`가 빠져 있습니다.

## Solution (해결 방안)

1. **GPIO 데이터시트의 순수 16핀 범용 MCU 스펙화 및 보드 핀 배정 분리**:
   - `Virtual MCU Datasheet`의 GPIO 섹션에서 보드 부품명을 모두 제거하고, `BSRR`(`31:16 BR[15:0]`, `15:0 BS[15:0]`)과 정확히 정합되는 16핀 범용 GPIO 포트(`31:16 RESERVED` + `15:0 DIR[15:0]` / `OUT[15:0]` / `IN[15:0]`) 규격으로 통일합니다.
   - 실제 보드에 어떤 부품이 어느 핀에 연결되는지는 `IEC 61851-1 & Testbed Spec` 탭의 `Testbed I/O 및 핀 배정` 섹션이 전담하도록 역할을 분리하고, GPIO 문서 본문에서 해당 핀 배정 섹션을 원클릭으로 여는 딥링크 액션과 보드 심볼 해석 매핑을 제공합니다.
2. **GPIO 4개 레지스터 정적 32비트 비트 배치도 제공**:
   - 부분 클릭 토글과 동적 Hex/C 코드 생성 줄을 제거하고, `DIR`, `OUT`, `IN`, `BSRR` 4개 레지스터 모두에 일관된 1줄 정적 32비트 비트 배치 다이어그램을 표시하여 상·하위 비트 구조를 한눈에 읽을 수 있게 합니다.
3. **데이터시트 `Live` 표시 전면 제거 및 `Watch & MMIO` 전체 주변장치 확장**:
   - `Reference Manual`의 모든 레지스터 카드에서 `Live` 헤더 값, `Live` 테이블 열, 활성 비트필드 행 하이라이트를 제거해 순수 정적 하드웨어 스펙 문서로 유지합니다.
   - 실시간(및 스냅샷 커서 시점) 레지스터 조회는 하단 `Watch & MMIO` 패널이 일원화하여 담당하도록 `UART0`, `ADC0`, `TIM0`, `EXTI`, `WDT` 레지스터·비트필드를 추가하고, `GPIO` 워치 비트 라벨도 보드 부품명 대신 범용 핀 번호(`P8`, `P2`, `P1`, `P0` 등)로 정리합니다.

## User Stories (사용자 스토리)

1. As a GPIO 데이터시트를 읽는 플레이어, I want 레지스터 표의 `Field`와 설명이 보드 부품명이 아닌 범용 16핀(`DIR[15:0]`, `OUT[15:0]`, `IN[15:0]`, `BS[15:0]`/`BR[15:0]`) 기준으로만 표기되길 원한다, so that 칩 자체의 레지스터 동작과 외부 보드 회로 배선을 혼동하지 않고 추상화 계층을 명확히 이해할 수 있다.
2. As a 현재 스테이지의 핀 연결 정보가 필요한 플레이어, I want GPIO 데이터시트 본문에서 `Testbed I/O 및 핀 배정` 문서로 바로 이동할 수 있길 원한다, so that 범용 핀 번호와 실제 테스트베드 회로 연결을 빠르게 대조할 수 있다.
3. As a 비트 위치를 시각적으로 확인하려는 플레이어, I want GPIO의 `DIR`, `OUT`, `IN`, `BSRR` 4개 레지스터 카드 아래에서 토글 없는 정적 32비트 비트 배치도를 보고 싶다, so that 일부 비트만 클릭되던 혼란 없이 `31:16`과 `15:0`(및 하위 `Bit 2..0`, Set/Reset 영역) 구조를 직관적으로 파악할 수 있다.
4. As a 데이터시트에서 초기값과 레지스터 명세를 확인하는 플레이어, I want `Reset` 값 옆에 시뮬레이션이나 자동 채점 하네스의 잔존 `Live` 값이 섞여 나오지 않길 원한다, so that 언제 문서를 열더라도 변하지 않는 정확한 하드웨어 기준 스펙만 읽을 수 있다.
5. As a 디버깅 및 파형 스냅샷 분석을 수행하는 플레이어, I want 하단 `Watch & MMIO` 패널에서 `SYS`, `GPIO`, `IRQ_CTRL`뿐 아니라 `UART0`, `ADC0`, `TIM0`, `EXTI`, `WDT`의 실시간 레지스터와 범용 GPIO 핀 비트를 모두 확인하고 싶다, so that 데이터시트 `Live` 열 없이도 전용 디버그 뷰 한곳에서 모든 주변장치 상태를 일관되게 추적할 수 있다.

## Implementation Decisions (구현 결정사항)

### 1. GPIO 매뉴얼 섹션 16핀 범용 스펙 및 보드 핀 배정 분리 계약
- **GPIO 레지스터 비트필드 스키마**:
  - `DIR` (`+0x00`, `RW`, `Reset: 0x0000_0000`):
    - `31:16` | `RESERVED` | `R` | `0` | 예약 비트 (0 유지)
    - `15:0` | `DIR[15:0]` | `RW` | `0x0000` | Pin `n` 입출력 방향 설정 (`n = 0..15`, `0 = Input`, `1 = Output`)
  - `OUT` (`+0x04`, `RW`, `Reset: 0x0000_0000`):
    - `31:16` | `RESERVED` | `R` | `0` | 예약 비트 (0 유지)
    - `15:0` | `OUT[15:0]` | `RW` | `0x0000` | Pin `n` 출력 래치 값 (`DIR[n] = 1`인 핀에 논리 레벨 출력, RMW 시 인접 비트 보존 필수)
  - `IN` (`+0x08`, `R`, `Reset: 0x0000_0000`):
    - `31:16` | `RESERVED` | `R` | `0` | 예약 비트 (항상 0)
    - `15:0` | `IN[15:0]` | `R` | `0x0000` | Pin `n` 현재 입력 상태 (`DIR[n] = 0`이면 외부 핀 입력, `DIR[n] = 1`이면 현재 출력 구동 레벨 반영)
  - `BSRR` (`+0x0C`, `W`, `Reset: 0x0000_0000`):
    - `31:16` | `BR[15:0]` | `W` | `0x0000` | Bit Reset — bit `(16 + n)`에 `1`을 쓰면 `OUT[n]`을 `0`으로 원자적 클리어 (`0` 쓰기는 무시)
    - `15:0` | `BS[15:0]` | `W` | `0x0000` | Bit Set — bit `n`에 `1`을 쓰면 `OUT[n]`을 `1`로 원자적 세트 (동일 핀 동시 Set/Reset 시 Set 우선)
- **문서 본문·코드 예제·심볼 매핑 분리**:
  - GPIO 섹션 요약, 본문 문단, 기본 C 코드 예제 라벨에서 보드 부품명을 제거하고 범용 핀 제어(`Pin 1 출력 제어` 등)로 기술합니다.
  - 매뉴얼 섹션 스키마가 선택적 연관 문서 참조(또는 GPIO 섹션의 `Testbed I/O 및 핀 배정` 참조 액션)를 지원하도록 구성하여, 클릭 시 에디터 문서 탭에서 보드 핀 배정 섹션이 열리도록 연결합니다.
  - 소스 코드 심볼 해석 인덱스에서 보드 배선 심볼(`CONTACTOR_COIL`, `STATUS_LED`, `FAULT_LED`, `CONTACTOR_AUX`)은 범용 GPIO 데이터시트 대신 `Testbed I/O 및 핀 배정` 섹션으로 해석되도록 정렬합니다(단, `GPIO`, `GPIO->DIR`, `GPIO->OUT`, `GPIO->IN`, `GPIO->BSRR`은 그대로 GPIO 데이터시트로 해석).

### 2. GPIO 4개 레지스터 정적 32비트 비트 배치도 (프로토타입 `gpio_diagram_prototype.html` 확정 레이아웃)
프로토타입 안 A에서 클릭 토글 상태와 동적 코드 생성 영역을 제거하여 확정한 정적 세그먼트 모델:

```ts
type GpioRegisterDiagramSpec =
  | {
      regName: 'DIR' | 'OUT' | 'IN';
      segments: readonly [
        { bits: '31:16'; label: '31:16 RESERVED'; muted: true },
        { bits: '15:3'; label: `15:3 ${'DIR' | 'OUT' | 'IN'}[15:3]` },
        { bits: '2'; label: 'Bit 2' },
        { bits: '1'; label: 'Bit 1' },
        { bits: '0'; label: 'Bit 0' },
      ];
    }
  | {
      regName: 'BSRR';
      segments: readonly [
        { bits: '31:16'; label: '31:16 BR[15:0] (Bit Reset)' },
        { bits: '15:0'; label: '15:0 BS[15:0] (Bit Set)' },
      ];
    };
```

- 모든 세그먼트는 비대화형(non-interactive) 정적 시각 요소로 렌더링하며, 버튼 토글·`aria-pressed`·동적 Hex/C 스니펫 출력줄을 두지 않습니다.
- Stage `0-1` 스포트라이트 워크스루 4단계가 `DIR` 비트 배치도 식별자(`gpio-bit-diagram-DIR`)를 계속 타겟팅하여 정상 하이라이트되도록 식별자 호환성을 유지합니다.

### 3. 데이터시트 `Live` 제거 및 `Watch & MMIO` 전체 주변장치 통합
- **데이터시트 정적화**:
  - 매뉴얼 본문 뷰(`SectionDetailView`) 인터페이스와 레지스터 카드 렌더링에서 실시간 레지스터 맵 의존성, 헤더의 `Live: 0x...` 배지, 테이블의 `Live` 컬럼, 비트필드 활성 행 하이라이트를 제거합니다.
  - 문서 전용 뷰(에디터 문서 패인 및 보조 창 문서 뷰 등)로 전달되던 불필요한 매뉴얼용 실시간 레지스터 전달 경로를 함께 정리하되, `Watch & MMIO` 및 오실로스코프 스냅샷 동기화 계약은 그대로 보존합니다.
- **`Watch & MMIO` 패널 확장 및 범용 GPIO 핀 라벨**:
  - 기존 `SYS`, `GPIO`, `IRQ_CTRL`에 더해 `Virtual MCU`의 나머지 MMIO 주변장치인 `UART0`(`SR`), `ADC0`(`CR`, `SR`, `DR`), `TIM0`(`CR`, `PSC`, `ARR`, `CCR`, `SR`, `IER`, `CNT`), `EXTI`(`CR`, `SR`, `IER`), `WDT`(`PR`, `RLR`, `SR`)를 워치 대상에 등록하여 실시간 및 스냅샷 커서 시점 값을 모두 조회할 수 있게 합니다(쓰기 전용 명령 레지스터인 `GPIO->BSRR`, `UART0->TXDR`, `WDT->KR`은 읽기 시 항상 0이므로 상태/설정 레지스터 중심으로 노출).
  - `Watch & MMIO`의 `GPIO->DIR`, `GPIO->OUT`, `GPIO->IN` 비트필드 표기는 보드 부품명(`COIL`, `STATUS`, `FAULT`, `AUX`) 대신 범용 핀 식별자(`P8`, `P2`, `P1`, `P0` 및 상위 비트 요약 등)로 표기합니다.
- **UI 용어집 동기화**:
  - 워크벤치 UI 변경에 맞춰 UI 용어집의 매뉴얼 본문 뷰(`SectionDetailView`)와 워치 · MMIO 패널(`DebugWatchPanel`) 항목 설명을 최신 상태로 갱신합니다.

## Testing Decisions (테스트 결정사항)

- **검증 기준**: 내부 상태 변수나 마크업 구현 세부가 아니라 플레이어에게 노출되는 매뉴얼 스펙 내용, 문서 간 딥링크 이동, 정적 비트 배치도 표시, 데이터시트 내 `Live` 부재, `Watch & MMIO` 패널의 전 주변장치 실시간 값 및 스냅샷 반영 동작을 검증합니다.
- **사전 합의된 핵심 테스트 심 (Pre-agreed Seams — `/ticket-runner` 자율 실행 기준)**:
  1. **`WorkbenchShell` 통합 UI 심** (인메모리 워크스페이스 브리지 + React Testing Library)
     - *Catches*: GPIO 매뉴얼 탭의 범용 16핀 표와 4개 레지스터(`DIR`/`OUT`/`IN`/`BSRR`) 정적 32비트 배치도 렌더링(토글 버튼 및 보드 부품명 부재), GPIO 문서에서 `Testbed I/O 및 핀 배정` 섹션으로의 딥링크 전환, Stage `0-1` 스포트라이트 4단계 하이라이트 정상 동작, 모든 매뉴얼 레지스터 카드에서의 `Live` 값·열·행 하이라이트 완전 제거, `Watch & MMIO` 패널의 8개 주변장치(`SYS`/`GPIO`/`UART0`/`ADC0`/`TIM0`/`IRQ_CTRL`/`EXTI`/`WDT`) 실시간 값 및 범용 GPIO 핀 라벨 렌더링.
     - *Misses*: 실제 Electron 멀티윈도우 환경의 픽셀 단위 줄바꿈 및 CSS 시각 스타일 디테일.
  2. **`CurriculumRegistry` & `ManualSymbolIndex` 공개 인터페이스 심**
     - *Catches*: GPIO 섹션의 4개 레지스터 비트필드(`31:16 RESERVED` + `15:0`) 스키마 무결성, 보드 부품명 비혼입 검증, 보드 심볼(`CONTACTOR_COIL` 등) → `Testbed` 핀 배정 섹션 및 `GPIO->*` → GPIO 데이터시트 심볼 해석 정확성, Markdown 전체 복사 결과의 순수 정적 스펙 일치 여부.
     - *Misses*: React 컴포넌트 이벤트 바인딩 및 워크벤치 패인·드로어 레이아웃 전환 상호작용.
- **참고할 기존 테스트 패턴 (Prior Art)**:
  - 매뉴얼·브리핑·스포트라이트 통합 UI 테스트, 디버거·오실로스코프·검증 워크플로 통합 UI 테스트, 커리큘럼 레지스트리 및 매뉴얼 심볼 인덱스 단위 테스트 패턴을 따릅니다.

## Out of Scope (범위 제외 사항)

- `Virtual MCU`의 `GpioPeripheral` 하드웨어 에뮬레이션 로직이나 기존 스테이지(`0-1` ~ `4-3`)의 `Verification Scenario` 채점 하네스 변경
- `Testbed` 그래픽 PCB 보드나 오실로스코프 채널의 보드 신호명(`CONTACTOR_COIL`, `STATUS_LED` 등 — 테스트베드 고유 도메인) 변경
- `GPIO` 외 다른 주변장치(`ADC0`, `TIM0` 등)에 대한 32비트 비트 배치 다이어그램 신설
- `Watch & MMIO` 패널의 주변장치별 접기/펼치기 필터나 사용자 정의 레지스터 즐겨찾기 기능

## Further Notes (기타 참고사항)

- 레포지토리 에이전트 규칙의 TDD(Red-Green-Refactor), 격리된 인메모리 테스트 환경, 워크벤치 UI 변경 시 UI 용어집 동시 갱신 원칙을 준수합니다.
