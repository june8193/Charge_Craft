# Spec: Testbed 그래픽 도입 (Stage 1-1 MCU · LED & 신호 흐름)

## Problem Statement (문제 정의)

현재 `Testbed`는 4개의 텍스트 기반 LED/IO 상태 카드(`STATUS LED`, `FAULT LED`, `CONTACTOR COIL`, `AUX INPUT`)만 표시하고 있다. 이 때문에 Stage 1-1 학습자가 `Virtual MCU`의 레지스터(`GPIO_DIR`, `GPIO_OUT`, `GPIO_IN`) 조작이 실제 하드웨어 핀과 부품으로 어떻게 연결되어 신호가 흐르는지 직관적으로 체감하기 어렵고, `GPIO_DIR` 미설정으로 출력이 나가지 않는 실수 원인도 한눈에 파악하기 어렵다.

## Solution (해결 방안)

도킹 우측 사이드바 `Testbed`의 기존 4개 LED/IO 카드 상단에 **2D 탑다운 인라인 SVG PCB 그래픽 보드**를 병행 배치한다.
- **Mode A 신호 흐름 연출**: HIGH 상태 배선에 방향성 전류 흐름(`MCU → LED/COIL`, `AUX SW → MCU`)을 표시하고, `LOW → HIGH` 전환 순간 트레이스를 따라 이동하는 단발 펄스를 재생한다. `GPIO_DIR=0`인데 `GPIO_OUT=1`인 경우 Hi-Z 경고를 표시해 방향 설정 오류를 즉시 드러낸다.
- **시뮬레이션 상태 완전 연동**: `PAUSED` 및 읽기 전용 `Snapshot Cursor` 상태에서 연속 흐름을 정지(스텝 전환 시 단발 펄스만 재생)하고, 배속(`0.1x~5x`)에 따라 흐름 속도를 완만하게 조절하며, `HARDFAULT` 시 MCU 패키지에 붉은 경고 상태를 표시한다.
- **보드 인터랙션 및 확장성**: 보드 위 `AUX SW (Pin 8)`를 직접 클릭해 입력을 토글할 수 있고, 각 부품/핀 호버 시 핀 번호와 MMIO 비트 툴팁을 제공한다. 향후 CP/PP 아날로그, 충전구·충전건·전기차(EV) 씬 모듈을 붙일 수 있는 순수 뷰모델 + 확장 슬롯 구조로 설계한다.

## User Stories (사용자 스토리)

1. As a Stage 1-1 learner, I want to see the Virtual MCU, copper traces, LEDs, contactor coil, and AUX switch rendered as a 2D top-down PCB in the Testbed, so that I can intuitively understand how firmware controls physical hardware.
2. As a Stage 1-1 learner, I want to see directional signal flow on active traces and a traveling pulse whenever a pin transitions from LOW to HIGH, so that I can feel signals moving between the MCU and each peripheral.
3. As a Stage 1-1 learner, I want a distinct Hi-Z warning on the board when `GPIO_OUT` is set to 1 while `GPIO_DIR` is 0, so that I can immediately diagnose a missing output-direction configuration.
4. As an existing Charge Craft player, I want the existing 4 LED/IO status cards to remain visible and synchronized below the graphic board, so that I retain clear text readouts and backward-compatible controls.
5. As a debugging learner, I want the PCB graphic board to freeze continuous flow when paused or inspecting a Snapshot Cursor (while still firing a single pulse on step transitions), scale flow speed gently with simulation speed (`0.1x~5x`), and show a red fault state on the MCU during `HARDFAULT`, so that the visual state always matches the deterministic simulation.
6. As a Stage 1-1 learner, I want to click the AUX switch directly on the PCB board and hover over components to see pin numbers and MMIO register bits, so that I can test inputs and learn register mappings without leaving the Testbed.
7. As a Charge Craft developer, I want the PCB board view-model and SVG layer to expose a clean extension slot for future stages, so that Ch 1-4+ analog CP/PP, charging port, charging gun, and EV graphics can be added incrementally without rewriting Stage 1-1.

## Implementation Decisions (구현 결정사항)

- **점진적 보드 아키텍처 (뷰모델 + 레이어형 SVG)**:
  - `SimulationSnapshot`, `stageId`, `speed`를 입력으로 받아 보드 표시 상태를 계산하는 순수 뷰모델 변환 계층과 이를 렌더링하는 SVG 컴포넌트를 분리한다.
  - 프로토타입(Stage 1-1 SVG 프로토타입)을 통해 확정된 보드 뷰모델 핵심 타입 형태:
    ```ts
    export type PinSignalState = 'low' | 'driven' | 'hiz';
    export type PinDirection = 'out' | 'in';
    export type McuVisualState = 'idle' | 'running' | 'paused' | 'fault';
    export type TestbedBoardModule = 'gpio' | 'analog_cp_pp' | 'evse_vehicle';

    export interface PinVisualModel {
      pin: 0 | 1 | 2 | 8;
      direction: PinDirection;
      signalState: PinSignalState;
      dirConfigured: boolean;
      outBit: boolean;
      inBit: boolean;
    }
    ```
  - 이번 범위에서는 `'gpio'` 모듈을 구현하고, 보드 하단에 향후 챕터 확장 모듈(`'analog_cp_pp'`, `'evse_vehicle'`)을 마운트할 수 있는 확장 슬롯 영역을 둔다.
- **렌더링 및 반응형 레이아웃**:
  - 외부 그래픽 라이브러리 없이 인라인 SVG + CSS 애니메이션으로 구현한다.
  - ADR-0008의 도킹 우측 사이드바 폭 범위(`240px ~ 520px`)에서 선명하게 스케일링되며, 모든 SVG 텍스트 라벨은 최소 `12px` 가독성을 유지한다.
- **기존 카드 병행 유지**:
  - Testbed 내 실행 컨트롤 바와 기존 4개 LED/IO 카드 사이에 그래픽 보드를 배치한다.
  - 기존 4개 카드의 `data-testid` 및 `data-on` 속성은 그대로 보존한다.
- **시뮬레이션 연동 규칙**:
  - `PAUSED` 또는 읽기 전용 스냅샷 커서 상태에서는 CSS 연속 흐름 애니메이션을 일시정지한다. 단, 스텝 실행(`Step Over`/`Step Into`/`Inst Step`)이나 커서 이동으로 핀 상태가 `LOW → HIGH` 전환될 때는 단발 이동 펄스만 재생한다.
  - 배속(`0.1x ~ 5x`)에 따른 흐름 애니메이션 주기는 너무 느리거나 어지럽지 않도록 완만한 범위(예: `350ms ~ 1400ms`)로 클램핑한다.
  - `hardFault !== null`일 때 `McuVisualState`를 `'fault'`로 전환해 MCU 패키지 붉은 경고 테두리 및 `FAULT` 배지를 표시한다.
- **UI 용어 사전 동기화**:
  - UI 컴포넌트 및 인터랙션 추가에 맞춰 `docs/ui-glossary.md`를 함께 최신화한다.

## Testing Decisions (테스트 결정사항)

- 검증 기준: 구현 세부사항이 아닌 사용자 관점의 외부 관찰 동작(DOM/SVG 상태 속성, 펄스/Hi-Z 상태, 콜백 호출, 록스텝 연동)을 검증한다.
- 사전 합의된 테스트 심 (Pre-agreed Seams):
  1. **`TestbedStage` 공개 컴포넌트 인터페이스** (`SimulationSnapshot`, `speed`, `stageId`, `onToggleAux` → SVG 보드 상태/속성 및 콜백 검증)
     - **Catches**: 핀 상태·`GPIO_DIR` Hi-Z 경고·`LOW→HIGH` 펄스 트리거·`PAUSED`/`Snapshot Cursor` 정지·배속 스케일링·`HARDFAULT` MCU 경고·보드 `AUX SW` 클릭·호버 툴팁·기존 4개 카드 병행 동기화의 모든 UI 회귀.
     - **Misses**: 실제 브라우저 엔진의 픽셀 단위 CSS 키프레임 시각 품질 및 60fps 프레임 부드러움(jsdom 한계).
  2. **`WorkbenchShell` 통합 샌드박스 실행 심** (실제 C 펌웨어 빌드 → `Sandbox Run` → 라이브 `TestbedStage` 연동)
     - **Catches**: 실제 Virtual MCU 레지스터 조작(`GPIO_DIR`/`GPIO_BSRR`/`GPIO_IN`)과 그래픽 보드·기존 카드·`AUX SW → CONTACTOR` 록스텝 간 엔드투엔드 배선 누락 및 상태 불일치.
     - **Misses**: 미세한 CSS 애니메이션 타이밍/색상 회귀.
- 참고할 기존 테스트 패턴: 기존 `SandboxTestbed` 및 `EvseTestbedControls` 테스트 패턴.

## Out of Scope (범위 제외 사항)

- Ch 1-4+ 아날로그 CP/PP 커넥터, 충전구, 충전건, 전기차(EV) 그래픽 모듈의 실제 구현 (확장 슬롯 구조만 마련)
- Testbed의 Electron 보조 창 분리(Pop-out)
- MCU 칩 내부 레지스터/버스 블록 다이어그램(Mode B)
- 보드 부품 클릭 시 Reference Manual 해당 섹션 자동 열람 연동

## Further Notes (기타 참고사항)

- 60Hz 시뮬레이션 프레임 업데이트 시 불필요한 SVG DOM 재마운트가 발생하지 않도록 안정적인 SVG 요소 구조와 속성/클래스 토글 방식을 유지한다.
- jsdom 환경에서 테스트 가능한 명시적 `data-testid` 및 상태 속성(`data-signal-state`, `data-mcu-state` 등)을 부여한다.
