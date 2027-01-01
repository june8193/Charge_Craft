# Spec: MMIO 레지스터 카탈로그 및 인덱스 기반 Snapshot 링버퍼 통합

## Problem Statement (문제 정의)

`Virtual MCU`의 MMIO 레지스터 스키마가 메모리 맵 상수, 주변장치 버스, 평탄 스냅샷 필드, 비트필드 매핑, 워치 패널 하드코딩 목록, 초기 스냅샷 기본값 등 6개 모듈에 수동으로 복제되어 있다. 이 중복 때문에 다음과 같은 실제 드리프트와 마찰이 발생한다:

1. **Ch 3~8 `Snapshot Cursor` 과거 재현 누락**: 경량 이벤트 링버퍼(`SnapshotRingBuffer`)와 과거 시점 조회(`getSnapshotAtCycle`)가 Ch 2 기본 레지스터 수준에 머물러 있어 `TIM0_IC*`, `EXTI`, `WDT`, `CAN0`, `PLC0`, `S2 Switch`, `Inlet Lock` 이력이 기록되지 않는다.
2. **과거 조회 시 실시간 상태 누수**: `getSnapshotAtCycle()`이 링버퍼에 누락된 전류·온도·다이오드 단락·RCD 트립 등의 필드를 과거 시점 값이 아닌 현재 살아 있는 주변장치 상태에서 읽어와 `Snapshot Cursor` 정합성이 깨진다.
3. **신규 레지스터 추가의 6중 유지보수 비용**: 레지스터나 비트필드를 하나 추가/변경할 때마다 수십~수백 줄의 수동 매핑 테이블과 워치 패널 정의를 동시에 고쳐야 하며, 이미 일부 `PLC0` TCP 레지스터가 비트필드 맵에서 누락되어 있다.

## Solution (해결 방안)

단일 선언형 **MMIO 레지스터 디스크립터 카탈로그**와 고정 인덱스 Zero-GC `Uint32Array` 레지스터 블록을 도입해 `PeripheralBus`, `SnapshotRingBuffer`, `MmioBitfields`, `DebugWatchPanel`, 초기 스냅샷 기본값이 모두 동일한 정의와 슬라이스를 공유하도록 심화한다.

1. **단일 MMIO 레지스터 디스크립터 카탈로그**: Ch 0~8 전 주변장치(`SYS`~`PLC0` L2/TCP)의 주소, 이름, 리셋 기본값, 접근/비트필드 메타데이터, 그리고 연속 `Uint32Array` 인덱스를 한곳에서 선언한다.
2. **고정 인덱스 Zero-GC 링버퍼 확장**: `SnapshotRingBuffer` 각 슬롯이 연속 `Uint32Array` 레지스터 블록 슬라이스와 전체 물리 플랜트·결함 플래그·센서 이력을 Zero-GC로 저장하도록 확장하고, 과거 조회 시 실시간 주변장치 참조를 전면 제거한다.
3. **카탈로그 파생 비트필드·워치 패널**: 수동 50개 문자열 맵, 수백 줄의 워치 패널 레지스터/비트필드 정의, 평탄 초기 스냅샷 상수를 카탈로그 파생으로 교체한다.

## User Stories (사용자 스토리)

1. As a Ch 3~8 펌웨어를 디버깅하는 플레이어, I want 오실로스코프 파형의 과거 시점을 클릭(`Snapshot Cursor`)했을 때 당시의 `TIM0_IC`, `EXTI`, `WDT`, `CAN0`, `PLC0`, `S2 Switch`, `Inlet Lock` 레지스터와 전류·온도·결함 상태가 그대로 복원되길 원한다, so that 과도 결함 발생 순간의 원인을 정확히 역추적할 수 있다.
2. As a `Watch & MMIO` 패널을 열람하는 플레이어, I want `PLC0` TCP 레지스터를 포함한 최신 주변장치와 비트필드가 빠짐없이 표시되고 `Reference Manual` 정의와 일치하길 원한다, so that 디버깅 중 오인이나 누락을 겪지 않는다.
3. As a 새로운 `Virtual MCU` 주변장치 레지스터를 추가하는 개발자/에이전트, I want 카탈로그에 레지스터 항목 하나만 선언하면 링버퍼 기록, 과거 복원, 비트필드 조회, 워치 패널 표시가 자동으로 일관되게 연동되길 원한다, so that 6곳의 수동 동기화 실수를 방지할 수 있다.

## Implementation Decisions (구현 결정사항)

- **Zero-GC `TypedArray` 및 읽기 전용 `Snapshot Cursor` 준수 (`ADR-0005`, `ADR-0006`, `ADR-0008`)**:
  - 링버퍼 기록 경로는 매 샘플 객체 할당을 유발하지 않도록 고정 크기 연속 `TypedArray` 슬라이스를 사용한다.
  - 과거 시점 조회(`getSnapshotAtCycle`)는 오직 해당 링 슬롯에 저장된 레지스터 블록과 플랜트/결함 이력만 사용하며, 현재 살아 있는 주변장치나 플랜트 상태를 절대 읽지 않는다.
- **카탈로그 단일 진실 공급원(SSOT)**:
  - 카탈로그가 주소, 표시명, 소속 주변장치, 리셋 값, 비트필드 구조, 링버퍼 인덱스를 단일 정의로 보유한다.
  - 기존 메모리 맵 상수 및 주변장치 레지스터 오프셋과 카탈로그 간 1:1 정합성 불변식을 테스트로 강제한다.
- **점진적 통합**:
  - 카탈로그 정의 → 링버퍼 확장 및 실시간 누수 제거 → `MmioBitfields`·초기 스냅샷·`DebugWatchPanel` 파생 전환 → Ch 4/7/8 E2E 검증 순으로 단계별 마이그레이션을 수행한다.
- **UI 용어 사전 동기화**: `Watch & MMIO` 표시 항목이나 상호작용이 달라지면 `docs/ui-glossary.md`를 함께 최신화한다.

## Testing Decisions (테스트 결정사항)

- **검증 기준**: 내부 배열 인덱스 숫자나 컴포넌트 내부 구현이 아니라, 카탈로그 정합성, 과거 시점 복원 값의 정확성(실시간 상태 변경 이후에도 과거 값 불변), `Watch & MMIO` 화면의 레지스터·비트필드 표시 정합성을 TDD(`Red → Green → Refactor`)로 검증한다.
- **사전 합의된 테스트 심 (Pre-agreed Test Seams — 사용자 승인 완료)**:
  1. **MMIO 카탈로그 & 링버퍼 스냅샷 심 (`SnapshotRingBuffer` + `SimulationSession.getSnapshotAtCycle` + `MmioBitfields`)**:
     - *Catches*: Ch 0~8 전 주변장치 레지스터·결함 플래그의 과거 시점 불일치, 실시간 값 누수, 주소/비트필드 메타데이터 불일치, 링버퍼 랩어라운드 및 불필요한 객체 할당 회귀.
     - *Misses*: React 워치 패널 테이블 렌더링 및 CSS 레이아웃.
  2. **오실로스코프 · Watch & MMIO 통합 UI 심 (`DebugWatchPanel` + `OscilloscopeWorkflow` RTL 렌더링)**:
     - *Catches*: 카탈로그 파생 레지스터/비트필드 표시 누락, 파형 클릭(Snapshot Cursor) 시 과거 `CAN0`/`PLC0`/`S2`/결함 값 갱신 실패.
     - *Misses*: 실제 고배속 실행 시 V8 GC 프로파일링(코어 할당 검증으로 보완).
- **참고할 기존 테스트 패턴 (Prior Art)**: 오실로스코프 및 링버퍼 테스트, 시뮬레이션 세션 테스트, 오실로스코프 워크플로 및 디버거 워크플로 테스트.

## Out of Scope (범위 제외 사항)

- 신규 `Virtual MCU` 주변장치 또는 신규 MMIO 레지스터 기능 추가
- 오실로스코프 캔버스 시각 리디자인
- `SimulationProtocol` Worker 심 및 `Testbed Plant` 분리(`sim-stimulus-telemetry-and-plant-seam`에서 수행)

## Further Notes (기타 참고사항)

- `sim-stimulus-telemetry-and-plant-seam` 완료 이후 진행하면 `SimulationSnapshot`과 링버퍼 간 레지스터 블록 연결이 가장 간결해진다.
