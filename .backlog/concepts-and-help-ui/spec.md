# Spec: 용어·개념 도움말 UI (Concepts & Help & Inline Term Popover)

## Problem Statement (문제 정의)

Stage 1-1에 처음 진입한 플레이어(C 기본 문법은 알지만 임베디드·EVSE 도메인에는 익숙하지 않은 사용자)가 첫 화면의 미션 브리핑, 매뉴얼, 진단 카드에서 `mcu.h`, `MMIO`, `HAL`, `GPIO`, `volatile`, `BSRR`, `HardFault`, `EVSE`, `컨택터 코일` 등 전문 용어를 설명 없이 마주하게 됩니다.
기존 통합 매뉴얼 창은 하단 도구 런처 바에 `Datasheet`, 창 제목에 `Reference Manual (Datasheet)`로 표기되어 있어 하드웨어 레지스터 스펙 외에 기초 개념 도움말을 찾는 진입점으로 인지하기 어렵고, 본문 내에서 낯선 용어를 만났을 때 즉시 뜻을 확인하고 관련 문서로 넘어갈 수 있는 인라인 도움말 장치가 없습니다.

## Solution (해결 방안)

1. **통합 매뉴얼 창 및 런처 개편**: 하단 도구 런처 바 버튼을 `Docs & Help`로, 플로팅 창 제목을 `Docs & Reference Manual`로 변경하여 레퍼런스 문서와 개념 도움말의 단일 진입점임을 명확히 합니다.
2. **`Concepts & Help` 탭 신설**: 기존 3개 탭(`Virtual MCU Datasheet`, `IEC 61851-1 & Testbed Spec`, `C & Build Guide`) 옆에 4번째 탭 `Concepts & Help`를 추가하고, Ch 1~Ch 5 전 스테이지의 핵심 용어를 수록합니다. 아직 도달하지 않은 스테이지의 용어는 기존 데이터시트와 동일하게 순차 해금(`🔒 잠금`) 처리하되, Stage 1-1 브리핑·진단에서 즉시 마주치는 핵심 용어는 `1-1`부터 바로 열람할 수 있게 합니다.
3. **5-섹션 용어 상세 카드 & 통합 검색**: 각 용어는 `한 줄 요약`, `쉬운 비유`, `Charge Craft에서는?`, `간단 예시`, `관련 기술 문서 열기` 5개 섹션으로 구성하며, `현재 스테이지 핵심` / `전체` 필터와 4개 탭 통합 키워드 검색을 지원합니다.
4. **3대 텍스트 영역 인라인 용어 강조**: 미션 브리핑(`MissionBriefingPanel`), 매뉴얼 본문(`Docs & Reference Manual`), 진단 에러 카드(`DiagnosticsDrawer`) 내 해금된 용어에 점선 밑줄을 표시하고(문단/항목당 첫 등장만 강조), 마우스 호버 시 요약 툴팁, 클릭 시 쉬운 비유가 포함된 고정 팝오버(`Concepts & Help에서 자세히 보기` / `관련 기술 문서 →`)를 제공합니다.

## User Stories (사용자 스토리)

1. As a Stage 1-1 beginner, I want to hover or click unfamiliar terms like `MMIO`, `mcu.h`, `HAL`, `volatile`, and `BSRR` directly inside the Stage Briefing, so that I can understand what they mean without leaving my current task.
2. As a player looking for conceptual help, I want the bottom launcher button and manual window to be labeled `Docs & Help` and `Docs & Reference Manual`, so that I immediately know where to look for both hardware specs and concept explanations.
3. As a player progressing through Ch 1 to Ch 5, I want a `Concepts & Help` tab with `현재 스테이지 핵심` and `전체` filters plus cross-tab search, so that I can focus on terms relevant to my current stage while avoiding spoilers for locked future chapters.
4. As a learner reading a concept entry, I want a structured card with a one-line summary, an intuitive analogy, in-game context, a minimal example, and a deep-link to the related technical spec section, so that I can bridge intuition to actual firmware implementation.
5. As a player debugging a build or runtime failure in the Diagnostics Drawer, I want inline term tooltips and popovers on diagnostic explanations (e.g., `MMIO`, `HardFault`, `volatile`), so that I can understand why a fault occurred and jump straight to the relevant help or datasheet section.
6. As a player reading the Mission Briefing, I want a quick action button (`이 스테이지 핵심 용어 보기`) that opens `Docs & Reference Manual` directly to the `Concepts & Help` tab filtered for the active stage, so that I can review all key concepts for the mission in one place.

## Implementation Decisions (구현 결정사항)

### 1. 명칭 개편 및 `Concepts & Help` 탭 구조
- 하단 도구 런처 바의 `Datasheet` 라벨을 `Docs & Help`로, 플로팅 창 제목 `Reference Manual (Datasheet)`를 `Docs & Reference Manual`로 변경합니다.
- 매뉴얼 탭 목록에 4번째 탭 `Concepts & Help`를 추가합니다.
- 상단 검색 입력창은 기존 3개 탭과 `Concepts & Help` 탭을 모두 포함한 4탭 통합 검색을 수행하며, 검색 결과 클릭 시 해당 항목이 속한 탭과 상세 뷰로 즉시 전환합니다.

### 2. 개념 용어 데이터 스키마 (프로토타입 `glossary_ui_prototype.html` 확정 구조)
```ts
export type ConceptCategory =
  | '임베디드 기초'
  | 'C & 빌드'
  | '주변장치'
  | '펌웨어 아키텍처'
  | 'EVSE 도메인';

export interface ConceptGlossaryEntry {
  id: string;
  title: string;
  matchPatterns: readonly string[]; // 인라인 매칭용 표기 변형(예: ['MMIO', 'Memory-Mapped I/O'])
  category: ConceptCategory;
  unlockedFromStage: string;        // 순차 해금 기준 스테이지 (예: '1-1', '1-3', '2-1', '3-1', '4-1', '5-1')
  stageIds: readonly string[];      // '현재 스테이지 핵심' 필터 매핑 스테이지 목록
  shortSummary: string;             // 한 줄 요약 (호버 툴팁 & 카드 공용)
  analogy: string;                  // 쉬운 비유 (팝오버 & 카드 공용)
  inGameContext: string;            // Charge Craft에서의 맥락
  example: string;                  // 간단 예시 (정답 스포일러를 피한 개념 패턴)
  relatedManualSectionId?: string;  // 관련 기술 문서(Datasheet/IEC/C-Guide) 딥링크 ID
}
```

### 3. Ch 1~Ch 5 수록 범위 및 순차 해금 규칙
- Ch 1~Ch 5 전 스테이지 핵심 용어를 일괄 수록하되, Ch 1(특히 Stage 1-1~1-4) 용어를 촘촘히 배치합니다.
- **Stage 1-1 즉시 해금 용어**: `MMIO`, `mcu.h`, `HAL`, `GPIO`, `volatile`, `BSRR`, `RMW`, `비트 마스킹`, `EVSE`, `컨택터 코일`, `HardFault`, `Flash`, `SRAM`, `레지스터` 등 첫 스테이지 브리핑·매뉴얼·진단에 등장하는 기초 개념.
- **순차 해금**: 이후 챕터/스테이지 개념(`UART0`, `폴링`, `ADC0`, `헤더 가드`, `분할 컴파일`, `extern`/`static`, `Makefile`, `PWM`, `ISR`, `인터럽트`, `CP/PP`, `Fault Latch`, `WDT`, `상태 머신` 등)은 기존 매뉴얼과 동일한 스테이지 랭크 비교 규칙으로 해금하며, 미해금 항목은 목차에서 잠금(`🔒`) 상태로 표시하고 본문 진입을 막습니다.
- `현재 스테이지 핵심` 필터 선택 시 현재 활성 스테이지의 `stageIds`에 포함된 해금 용어만 목록에 표시하고, `전체` 선택 시 해금·잠금 포함 전체 용어 목차를 표시합니다.

### 4. 인라인 용어 매칭 불변식 (Invariants)
- **해금된 용어만 매칭**: 현재 스테이지에서 아직 잠긴 용어는 본문에서 강조(점선 밑줄)하지 않습니다.
- **문단/항목당 첫 등장 1회 제한**: 동일한 문단(또는 리스트 항목/진단 카드) 안에서는 같은 용어 `id`가 여러 번 나오더라도 최초 1회만 인라인 강조를 적용해 시각적 과밀을 방지합니다.
- **긴 패턴 우선 및 단어 경계 준수**: `matchPatterns` 중 길이가 긴 패턴을 우선 매칭하고, 영문/식별자 토큰이 다른 단어의 일부로 잘못 잘리지 않도록 경계를 검사합니다.
- **인라인 코드 칩 공존**: 기존 백틱(`` `...` ``) 인라인 코드 토큰 렌더링을 유지하면서 일반 텍스트 세그먼트에 용어 매칭을 적용하거나, 백틱 내부가 매칭 대상 용어(`mcu.h`, `volatile` 등)인 경우에도 일관되게 강조·상호작용할 수 있도록 처리합니다.

### 5. 인라인 툴팁 · 클릭 팝오버 상호작용 규칙
- **적용 대상**: 미션 브리핑(`MissionBriefingPanel`의 배경·목표·제약·체크리스트·힌트), 매뉴얼 본문(`Docs & Reference Manual`의 요약·문단), 진단 드로어 에러 카드(`DiagnosticsDrawer`의 Diag 탭 메시지/요약) 3개 영역.
- **호버 툴팁**: 점선 밑줄 용어에 마우스를 올리면 용어 제목과 `shortSummary`를 담은 경량 툴팁을 표시합니다.
- **클릭 고정 팝오버**: 용어를 클릭(또는 키보드 활성화)하면 `title`, `category`, `shortSummary`, `analogy`와 두 개의 액션 버튼(`Concepts & Help에서 자세히 보기`, `관련 기술 문서 →`)을 담은 팝오버를 고정 표시합니다.
- **닫기 및 전환**: 팝오버 바깥 영역 클릭, 닫기(`×`) 버튼 클릭, `Esc` 키 입력 시 팝오버를 닫습니다. 딥링크 버튼을 누르면 팝오버를 닫고 `Docs & Reference Manual` 창을 연 뒤 최상단으로 포커스하며 대상 탭/섹션으로 이동합니다.
- **브리핑 바로가기**: 미션 브리핑 창에 `이 스테이지 핵심 용어 보기` 버튼을 두어 클릭 시 `Docs & Reference Manual`의 `Concepts & Help` 탭을 열고 `현재 스테이지 핵심` 필터를 활성화합니다.

### 6. 문서 및 테스트 동기화
- `src/renderer/workbench/` UI 변경 규칙에 따라 `docs/ui-glossary.md`(ASCII 레이아웃 맵, 영역·창별 용어 표, 인터랙션 사전)와 루트 `GLOSSARY.md`(Reference Manual UI 약칭)를 최신화합니다.
- 기존 테스트에서 구 명칭(`Datasheet`, `Reference Manual (Datasheet)`)을 검증하던 부분을 새 명칭(`Docs & Help`, `Docs & Reference Manual`)에 맞게 갱신합니다.

## Testing Decisions (테스트 결정사항)

- **검증 기준**: 내부 구현 세부가 아니라 플레이어/개발자가 관찰 가능한 외부 동작(창 열기/닫기, 탭 전환, 필터/검색 결과, 잠금 표시, 호버 툴팁 및 클릭 팝오버 표시/닫기, 딥링크 이동, 매칭 불변식)을 검증합니다.
- **핵심 테스트 심 (Pre-agreed Seams)**:
  1. **`WorkbenchShell` 통합 UI 심** (인메모리 `WorkspaceBridge` + React Testing Library)
     - *Catches*: 하단 런처 `Docs & Help` 토글, `Docs & Reference Manual` 창 제목 및 4개 탭 전환, `현재 스테이지 핵심`/`전체` 필터, 4탭 통합 검색, 잠금 용어 비활성화, 브리핑·매뉴얼 본문·진단 카드의 인라인 호버 툴팁 및 클릭 팝오버 상호작용, `Concepts & Help` 및 기술 문서 딥링크 이동 회귀.
     - *Misses*: 실제 브라우저/Electron 환경의 픽셀 단위 팝오버 뷰포트 경계 클램핑 좌표 및 CSS 시각적 대비.
  2. **`CurriculumRegistry` & 인라인 용어 매칭 공개 인터페이스**
     - *Catches*: Ch 1~Ch 5 용어의 스테이지별 순차 해금 경계, `현재 스테이지 핵심` 필터 정확성, 통합 검색 누락, 문단당 첫 등장 1회 제한·긴 패턴 우선 매칭·단어 경계·잠금 용어 미강조·인라인 코드(`` `...` ``) 공존 불변식 위반.
     - *Misses*: React DOM 포인터/키보드 이벤트 핸들링 및 외부 클릭 닫기 상태 전이.
- **참고할 기존 테스트 패턴 (Prior Art)**:
  - UI 통합 테스트: `tests/renderer/DatasheetAndBriefing.test.tsx`, `tests/renderer/WorkbenchShell.test.tsx`
  - 커리큘럼·인덱스 단위 테스트: `tests/core/CurriculumRegistry.test.ts`

## Out of Scope (범위 제외 사항)

- 코드 에디터(`CodeMirrorEditor`)의 기존 레지스터 심볼 호버(`ManualSymbolIndex`) 구조 변경 또는 통합
- 테스트베드(`TestbedStage`) 하드웨어 LED/전압 프리셋 버튼 라벨에 대한 인라인 팝오버 추가
- 별도의 독립 `Glossary` 플로팅 창 및 하단 런처 슬롯 신설
- 외부 웹 위키 링크 또는 네트워크 기반 문서 페치

## Further Notes (기타 참고사항)

- ADR-0005의 플로팅 워크벤치 창 구조 및 `GLOSSARY.md`의 Reference Manual 원칙(정답지/튜토리얼 팝업 대신 스스로 문제를 해결할 수 있도록 돕는 인게임 통합 기술 문서)을 준수합니다.
- 테스트는 프로젝트 `GEMINI.md`의 TDD(Red-Green-Refactor) 및 격리 원칙(인메모리 브리지 사용)을 따릅니다.
