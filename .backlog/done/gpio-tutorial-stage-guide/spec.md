# Spec: Stage 0-1 입문 튜토리얼 · 데이터시트 가이드 · Testbed UX 개선

## Problem Statement (문제 정의)

Charge Craft의 첫 번째 스테이지(`1-1`)에 처음 진입한 플레이어가 다음과 같은 복합적인 진입장벽에 막혀 시작 단계에서 이탈하거나 정체되는 문제가 있습니다.

1. **데이터시트 판독 장벽**: `Virtual MCU Datasheet`를 열더라도 `0x4000_1000 (+0x04)`, `RW / R / W`, `Reset: 0x0000_0000`, `Bits 31..0` 등 하드웨어 레지스터 표기가 무엇을 의미하는지 설명이 없어 읽는 법 자체를 알 수 없습니다.
2. **GPIO 레지스터 ↔ C 코드 변환 및 문법 장벽**: `GPIO` 레지스터 표를 보더라도 어떤 비트를 어떤 C 코드(`volatile uint32_t *`, 16진수 주소 표기, `1u << n`, `|=`, `&= ~`)로 옮겨야 하는지 연결하기 어렵고, 스테이지에서 바로 필요한 C 기초 문법을 즉시 찾아볼 수 있는 경로가 부족합니다.
3. **Testbed 실행·채점 흐름 혼동**: `Testbed` 상단에 `Sandbox Run`과 `Verify` 버튼이 동일한 강조 스타일로 나란히 배치되어 있고 역할 설명이나 사용 순서 안내가 없어, 두 버튼의 차이(내 `main()` 자유 실행·관찰 vs 숨겨진 자동 채점 시나리오로 스테이지 클리어)와 전체 실행 흐름을 직관적으로 이해할 수 없습니다.

## Solution (해결 방안)

1. **Stage `0-1` ("0-1. 첫 LED 켜기") 신설 및 필수 입문 관문화**:
   - Chapter 0(`ch0`) 단일 노드 `0-1`을 신규 플레이어 기본 시작점으로 추가하고, `0-1`을 `Verify` 통과해야 `1-1`이 해금되도록 구성합니다(단, 이미 `1-1` 이상을 진행 중인 기존 저장 워크스페이스는 하위 호환으로 잠기지 않도록 유지).
   - `0-1`에서는 `GPIO_DIR`·`GPIO_OUT` 매크로가 미리 준비된 초간단 스타터 코드에서 `Pin 1 (STATUS LED)` 방향 설정과 출력 ON 2줄만 작성해 `Sandbox Run`으로 녹색 LED 점등을 확인하고 `Verify`로 통과한 뒤, `1-1` 최초 진입 시 기존 4개 함수 뼈대 스타터로 깔끔하게 전환합니다.
2. **Stage `0-1` 5단계 스포트라이트(Spotlight) 워크스루**:
   - 나머지 화면을 어둡게 가리고 지금 클릭하거나 확인해야 할 대상 UI 요소만 밝게 비추며 말풍선으로 안내하는 5단계 인터랙티브 투어를 제공합니다(`GPIO 데이터시트 열기` → `Pin 1 확인` → `코드 2줄 작성` → `Sandbox Run으로 LED 점등 확인` → `Verify로 자동 채점 통과 및 Stage 1-1 해금`).
   - `← 이전`, `투어 숨기기`, `🔦 스포트라이트 가이드 다시 켜기`를 지원하여 플레이어가 흐름을 잃지 않도록 돕습니다.
3. **데이터시트 읽는 법 · GPIO 32비트 시각 다이어그램 · C 문법 가이드**:
   - `Docs & Reference Manual` 본문(`SectionDetailView`) 상단에 접이식 **「데이터시트 읽는 법」** 4항목 가이드와 레지스터 테이블 컬럼 헤더(`Bits (31..0)`, `Access`, `Reset`, `Address/Offset`) 호버 툴팁을 추가합니다.
   - `GPIO` 데이터시트의 `DIR`·`OUT` 레지스터 카드 아래에 클릭 가능한 **32비트 비트 다이어그램**(Pin 0/1/2 클릭 시 16진수 값과 대응 C 코드 실시간 갱신)과 C 코드 예제를 추가합니다.
   - `Docs & Help`(`C & Build Guide` 탭)에 `0-1`/`1-1`부터 해금되는 스테이지별 필수 C 문법 입문 섹션을 추가하고, `MissionBriefingPanel`에서 GPIO 데이터시트 바로가기와 필수 C 문법 바로가기 버튼을 제공합니다.
4. **Testbed 컨트롤 그룹 분리 및 미니 가이드**:
   - `Testbed`에서 `Sandbox Run`과 `Verify` 두 버튼을 유지하되, **「실험실 실행 (Sandbox)」**(`Sandbox Run`, `Pause`, `Reset`, `Speed`)과 **「미션 채점 · 제출 (Verify)」**(`Verify`)으로 시각적 그룹을 분리하고 각 버튼에 역할 설명 호버 툴팁을 부여합니다.
   - `Testbed` 헤더에 접이식 **`? 사용법`** 미니 가이드를 추가해 2단계 사용 흐름을 즉시 확인할 수 있게 합니다.

## User Stories (사용자 스토리)

1. As a 신규 플레이어, I want Stage `0-1`에서 화면의 어두운 배경 위로 클릭할 요소만 비춰주는 5단계 스포트라이트 가이드를 따라가고 싶다, so that 데이터시트 열기부터 코드 작성, `Sandbox Run`, `Verify`까지의 전체 흐름을 헤매지 않고 익힐 수 있다.
2. As a 데이터시트를 처음 보는 플레이어, I want 매뉴얼 상단의 「데이터시트 읽는 법」과 표 헤더 툴팁을 확인하고 싶다, so that 주소/오프셋, `RW/R/W`, `Reset`, `Bits 31..0` 표기의 의미를 바로 이해할 수 있다.
3. As a GPIO 데이터시트를 열람하는 플레이어, I want 32비트 레지스터 비트 다이어그램에서 Pin 0/1/2를 직접 클릭해 보고 싶다, so that 비트 위치 변화가 16진수 값과 C 비트 연산 코드로 어떻게 바뀌는지 직관적으로 파악할 수 있다.
4. As a C 포인터·비트 연산에 익숙하지 않은 플레이어, I want 미션 브리핑의 바로가기 버튼으로 현재 스테이지에 꼭 필요한 C 문법 가이드를 `Docs & Help`에서 즉시 열고 싶다, so that 문법 장벽 때문에 구현을 멈추지 않고 참고하며 진행할 수 있다.
5. As a Testbed를 사용하는 플레이어, I want `Sandbox Run`과 `Verify`가 역할별 그룹으로 나뉘어 있고 툴팁과 `? 사용법` 미니 가이드가 제공되길 원한다, so that 내 `main()` 자유 실행과 자동 채점 제출의 차이를 혼동 없이 구분해 사용할 수 있다.
6. As a Stage `0-1`을 클리어한 플레이어, I want `Verify` 통과 시 `1-1`이 자동 해금되고 `1-1` 최초 진입 시 4개 함수 뼈대 스타터로 자연스럽게 전환되길 원한다, so that 튜토리얼에서 배운 내용을 본격적인 GPIO 드라이버 구현으로 바로 이어갈 수 있다.
7. As a 이미 Stage `1-1` 이후를 진행 중인 기존 플레이어, I want 업데이트 후에도 기존 진행도와 작성 코드가 잠기거나 초기화되지 않길 원한다, so that 하던 작업을 중단 없이 계속할 수 있다.

## Implementation Decisions (구현 결정사항)

### 1. Stage `0-1` 커리큘럼 · 해금 · 스타터 전환 계약
- **커리큘럼 및 테크 트리**:
  - Chapter 0(`ch0`, "Chapter 0. 튜토리얼")과 단일 스테이지 `'0-1'`("0-1. 첫 LED 켜기")을 신설하고, 신규 워크스페이스의 기본 시작 스테이지(`DEFAULT_STAGE_ID`)를 `'0-1'`으로 설정합니다.
  - 테크 트리 최상단(Row 0)에 `'0-1'` 노드를 배치하고, `'1-1'` 노드의 선행 조건(`requires`)에 `'0-1'`을 추가하여 `'0-1'`을 `Verify` 통과해야 `'1-1'`이 해금되도록 합니다.
  - **하위 호환 규칙**: 기존 저장된 워크스페이스에서 `currentStageId`가 `'1-1'` 이상이거나 `'1-1'` 이상 스테이지가 이미 클리어된 경우, `'0-1'` 미클리어 상태라도 `'1-1'` 이후 노드가 잠기지 않도록 처리합니다.
- **Stage `0-1` 스타터 및 검증 시나리오 (`Verification Scenario`)**:
  - `0-1` 스타터 코드는 `GPIO_DIR`·`GPIO_OUT` 매크로가 정의되어 있고 `tutorial_turn_on_status_led()` 함수 안에 Pin 1 방향 설정 + 출력 ON 2줄만 작성하면 되도록 제공합니다.
  - `0-1` 자동 채점은 2개 시나리오로 구성합니다: (1) `DIR` 레지스터의 Pin 1 비트를 출력(1)으로 설정하고 인접 비트를 보존하는지 검증, (2) `OUT` 레지스터의 Pin 1(`STATUS_LED`)을 ON(1)으로 설정하는지 검증.
- **`0-1 → 1-1` 최초 진입 전환 규칙**:
  - `'0-1'`에서 `'1-1'`로 전환할 때 현재 작업 코드가 아직 `0-1` 튜토리얼 코드(예: `tutorial_turn_on_status_led` 포함 또는 `'1-1'` 최초 진입)라면 `'1-1'` 스타터 템플릿(4개 함수 뼈대)으로 깔끔하게 전환합니다. 이미 `'1-1'` 이후 코드를 작성한 경우에는 덮어쓰지 않습니다.

### 2. Stage `0-1` 스포트라이트 워크스루 상태 머신 (프로토타입 `stage0_tutorial_prototype.html` 확정 구조)
```ts
export type SpotlightStepId =
  | 'open-gpio-doc'
  | 'inspect-gpio-pin1'
  | 'write-pin1-code'
  | 'run-sandbox'
  | 'submit-verify';

export interface SpotlightWalkthroughState {
  stageId: string;
  currentStepIndex: number; // 0..4, 5 = completed
  isVisible: boolean;       // 투어 숨기기 / 다시 켜기 토글
}
```
- Stage `0-1` 활성 시에만 동작하며(`1-1` 이상에서는 자동 표시되지 않음), 대상 요소의 뷰포트 좌표(`getBoundingClientRect()`)를 기준으로 밝은 컷아웃·딤 백드롭·자동 경계 클램핑 말풍선을 배치하고 창 크기 변경(`resize`) 시 좌표를 재계산합니다.
- 대상 UI 상호작용(GPIO 데이터시트 열림 → 다음 버튼으로 확인 완료 → `tutorial_turn_on_status_led` 코드 수정/저장 → `Sandbox Run` 실행 → `Verify` 통과)에 따라 다음 단계로 자동 전이하며, `← 이전`, `투어 숨기기`, `🔦 스포트라이트 가이드 다시 켜기` 컨트롤을 제공합니다.

### 3. 데이터시트 읽는 법 · GPIO 32비트 시각 다이어그램 · C 문법 가이드
- **데이터시트 읽는 법 & 테이블 툴팁**: 레지스터 명세가 있는 매뉴얼 섹션 상단에 접이식 「데이터시트 읽는 법」 4항목(주소+오프셋 및 C 코드 작성 시 `_` 제거 규칙, `Access` 권한 `RW/R/W/R/W1C`, `Reset` 초기값, `Bits 31..0` 비트 번호)을 표시하고, 레지스터 테이블 컬럼 헤더에 요약 툴팁(`title`)을 부여합니다.
- **GPIO 32비트 인터랙티브 비트 다이어그램**: `GPIO` 섹션(`mcu-gpio`)의 `DIR` 및 `OUT` 레지스터 카드 아래에 32비트 시각 바(`31:9 RESERVED`, `8 AUX`, `7:3 예비`, 클릭 가능한 `Bit 2 FAULT`, `Bit 1 STATUS`, `Bit 0 COIL`)를 렌더링합니다. 비트를 클릭하면 0/1이 토글되며 16진수 값(`0x0000_0002` 등)과 대응 C 코드 스니펫이 실시간 갱신됩니다. 또한 `mcu-gpio` 섹션에 기본 C 코드 예제를 추가합니다.
- **스테이지 필수 C 문법 가이드 & 브리핑 바로가기**: `Docs & Help`의 `C & Build Guide` 탭에 `0-1`/`1-1`부터 해금되는 임베디드 C 기초 문법 섹션(포인터 역참조 `(volatile uint32_t *)`, 16진수 리터럴 `_` 제거, 시프트 `1u << n`, 비트 마스킹 `|=`, `&= ~`)을 추가하고, `MissionBriefingPanel`에 GPIO 데이터시트 바로가기와 이 스테이지 필수 C 문법 바로가기 버튼을 배치합니다.

### 4. Testbed 컨트롤 그룹 분리 및 미니 가이드
- `Testbed` 상단 컨트롤 영역을 **「실험실 실행 (Sandbox)」**(`Sandbox Run`, `Pause`, `Reset`, `Speed`)과 **「미션 채점 · 제출 (Verify)」**(`Verify`) 두 시각적 그룹으로 분리하고, 각 버튼에 역할 설명 호버 툴팁(`title`)을 추가합니다.
- `Testbed` 헤더에 접이식 **`? 사용법`** 버튼을 두고, 클릭 시 `Sandbox Run`(내 `main()` 자유 실행·관찰)과 `Verify`(자동 채점·클리어 제출)의 2단계 흐름을 설명하는 미니 가이드를 토글합니다.

### 5. UI 용어 사전 동기화
- `src/renderer/workbench/` UI 변경에 맞춰 `docs/ui-glossary.md`의 ASCII 레이아웃 맵, 영역·창별 용어 표, 인터랙션 상태 사전을 함께 최신화합니다.

## Testing Decisions (테스트 결정사항)

- **검증 기준**: 내부 구현 세부가 아니라 플레이어 관점의 외부 관찰 동작(Stage `0-1` 해금·채점·전환, 스포트라이트 5단계 전이 및 숨기기/재개, 데이터시트 가이드·비트 클릭 C 코드 갱신·C 문법 바로가기, Testbed 그룹 분리 및 `? 사용법` 토글)을 검증합니다.
- **사전 합의된 핵심 테스트 심 (Pre-agreed Seams)**:
  1. **`WorkbenchShell` 통합 UI 심** (인메모리 `WorkspaceBridge` + React Testing Library)
     - *Catches*: Stage `0-1` 초기 진입 및 스포트라이트 5단계 자동 전이·이전·숨기기/다시 켜기, 브리핑의 GPIO 데이터시트 및 C 문법 바로가기 이동, `SectionDetailView`의 「데이터시트 읽는 법」 토글 및 GPIO 32비트 비트 클릭 시 16진수/C 코드 갱신, `TestbedStage`의 Sandbox/Verify 그룹 분리·툴팁·`? 사용법` 토글, `0-1 → 1-1` 전환 시 `src/main.c` 스타터 교체.
     - *Misses*: 실제 Electron/Chromium 창 렌더링에서의 픽셀 단위 `getBoundingClientRect()` 스포트라이트 컷아웃 좌표 및 CSS 애니메이션 시각 품질.
  2. **`CurriculumRegistry` & `VerificationRunner` 공개 인터페이스 심**
     - *Catches*: Chapter 0 / Stage `0-1` 등록, 테크 트리 노드·의존성(`requires: ['0-1']`), `0-1` 클리어 필수 `1-1` 해금 규칙 및 기존 `1-1+` 저장 데이터 하위 호환, `0-1` Verification Scenario 2개 통과/실패 판정, C 문법 입문 섹션 및 `mcu-gpio` 예제 해금·검색 누락.
     - *Misses*: React DOM 이벤트 바인딩, 스포트라이트 포커스/오버레이 레이어링 상호작용.
- **참고할 기존 테스트 패턴 (Prior Art)**:
  - `tests/renderer/DatasheetAndBriefing.test.tsx`, `tests/renderer/SandboxTestbed.test.tsx`, `tests/renderer/VerifyWorkflow.test.tsx`, `tests/renderer/TechTreeOverlay.test.tsx`, `tests/renderer/WorkbenchShell.test.tsx`, `tests/core/CurriculumRegistry.test.ts`, `tests/core/VerificationRunner.test.ts`.

## Out of Scope (범위 제외 사항)

- Stage `1-2` 이후 스테이지 전용 스포트라이트 투어 확장
- `GPIO` 외 다른 주변장치(`UART0`, `ADC0`, `TIM0`, `WDT`)의 인터랙티브 32비트 비트 다이어그램 추가
- `Sandbox Run`과 `Verify`의 단일 버튼 통합 또는 2티어 채점 엔진 아키텍처 변경
- 외부 웹 위키 링크 또는 온라인 튜토리얼 스트리밍

## Further Notes (기타 참고사항)

- 프로젝트 `GEMINI.md`의 TDD(Red-Green-Refactor), 테스트 격리, `docs/ui-glossary.md` 자동 갱신 규칙을 준수합니다.
- `GLOSSARY.md`의 `Reference Manual` 원칙(정답지 대신 스스로 문제를 해결하도록 돕는 기술 문서)을 유지하면서 Stage `0-1` 입문 관문에서만 스포트라이트 온보딩을 제공합니다.
