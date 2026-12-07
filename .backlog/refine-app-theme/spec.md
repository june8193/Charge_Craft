# Spec: 워크벤치 UI 마감 · 일관성 · 다크 스크롤바 개선

## Problem Statement (문제 정의)

현재 Charge Craft는 기능적으로 완성도 높은 VS Code 도킹 워크벤치 및 시뮬레이션 환경을 갖추고 있으나, 여러 단계에 걸쳐 스타일과 컴포넌트가 누적되면서 다음과 같은 UI 마감 결함 및 이질감이 발생하고 있다:

1. **CSS 토큰 누락 및 색온도 파편화**: 정의되지 않은 CSS 커스텀 프로퍼티(`--cc-text-muted`, `--cc-hover`, `--cc-radius-md`, `--cc-border-strong`, `--cc-text-primary`)가 참조되어 비활성 에디터 탭 글자색 대비와 메뉴/버튼 호버 배경이 깨져 있다. 또한 기존 징크(Zinc) 그레이 + 스틸블루 다크 테마 내부에 Tailwind 기본 네이비 슬레이트(`#0f172a` / `#1e293b`) 및 네온 스카이(`#38bdf8`) 하드코딩 색상이 혼재되어 시각적 통일감이 떨어진다.
2. **네이티브 밝은 스크롤바 및 `<select>` 드롭다운 노출**: `color-scheme: dark` 및 커스텀 스크롤바 규칙이 없어 Windows Chromium 기본 밝은 스크롤바(`#f1f1f1` / `#c1c1c1`)와 흰색 `<select>` 드롭다운 팝업이 다크 패널과 강하게 충돌한다.
3. **OS 컬러 이모지 및 와이어프레임식 대괄호 HUD**: 좌측 액티비티 바, 잠금 슬롯, 가이드·복사 버튼 등에 OS 기본 컬러 이모지가 노출되고, 상단 HUD 모드 버튼이 `[1. Lab & Code]`처럼 대괄호 텍스트로 표기되어 프로토타입 느낌을 준다.
4. **`Testbed` 우측 사이드바(`340px`) 2열 찌그러짐 및 인터랙션 부재**: 과거 전체 화면 기준 2열 그리드가 `340px` 사이드바에 남아 `CP/PP` 아날로그 전압 프리셋이 좁게 눌리고 `EVSE` 결함 주입 패널이 좌측 절반 폭에만 갇히며, 주요 버튼의 호버·클릭 피드백과 수치 `tabular-nums` 정렬이 부족하다.
5. **과잉 중첩 테두리 및 평면적인 `HomeScreen`**: `MissionBriefingPanel`에서 제약 조건·체크리스트 항목마다 `1px` 테두리 박스가 중첩되고 접힌 힌트 영역에 점선 빈 박스가 표시되며, `HomeScreen` 역시 진행도 맥락 없이 단조로운 버튼 3줄이 중앙에 나열되어 있다.

## Solution (해결 방안)

기존의 징크 + 스틸블루 다크 팔레트와 VS Code 도킹 레이아웃 골격(ADR-0008)은 유지한 채, 프로토타입 검증으로 확정된 **`A2 · B1 · C1 · D2(우측 오픈 여백) · E1` 조합 및 CSS 토큰 일원화**를 적용한다:

1. **CSS 토큰 일원화 & `E1` 슬림 캡슐 다크 스크롤바**: `color-scheme: dark`, 누락 CSS 변수 복구, 하드코딩 네이비(`#0f172a`/`#1e293b`) 색상의 징크/스틸블루 통합, `JetBrains Mono` 폴백 및 `tabular-nums` 고정, `8px` 투명 트랙 슬림 캡슐 다크 스크롤바를 적용한다.
2. **`A2` 단색 SVG 아이콘 & 상단 HUD 세그먼트 탭**: 워크벤치 전반의 OS 컬러 이모지를 `1.5px` 스트로크 단색 SVG로 교체하고, 상단 HUD 모드 전환을 대괄호·번호 없는 `단색 아이콘 + 텍스트` 세그먼트 컨트롤 및 패널 분할 SVG 토글로 정돈한다.
3. **`B1` Testbed · `C1` 브리핑 · `D2` 홈 화면 마감**: `Testbed` LED/AUX를 `2×2` 컴팩트 타일로 배치하고 `CP/PP`·`EVSE`를 1열(`100%` 폭)로 확장하며, `MissionBriefingPanel` 중첩 박스와 빈 힌트 점선 박스를 제거하고, `HomeScreen`을 좌측 정렬 타이틀·진행도 카드·2열 보조 버튼(우측 오픈 여백)으로 개편한다.

## User Stories (사용자 스토리)

1. As a player, I want consistent Zinc/Steel-Blue surfaces, proper inactive tab contrast, working hover states, and aligned `tabular-nums` readouts across all panels, so that the workbench feels cohesive and numbers never jitter during simulation.
2. As a player, I want slim dark overlay scrollbars and dark native dropdowns across all scrollable panes, so that bright OS scrollbars no longer clash with the dark workbench.
3. As a player, I want crisp monochrome SVG icons replacing OS color emojis and an icon-and-label segmented Top HUD without raw brackets, so that the navigation chrome looks like a refined desktop engineering tool.
4. As a player, I want the `340px` `Testbed` sidebar to display a compact `2×2` LED/AUX tile grid and full-width `CP/PP` and `EVSE` fault controls with tactile hover/press feedback, so that controls are never squished into half-width columns.
5. As a player, I want the `MissionBriefingPanel` to remove redundant nested card borders around constraints, checklist items, and collapsed hints, so that mission instructions are easier to scan.
6. As a player, I want the `HomeScreen` to present a left-aligned title, campaign progress `이어하기` card, and side-by-side `새로 시작`/`종료` buttons with an open right canvas while keeping the existing dark palette, so that launching the app feels intentional and polished.
7. As a maintainer, I want `docs/ui-glossary.md` and the renderer test suite updated alongside these UI refinements, so that documentation and automated verification remain accurate.

## Implementation Decisions (구현 결정사항)

- **CSS 토큰 일원화 및 다크 네이티브 컨트롤**:
  - `:root`에 `color-scheme: dark` 및 HTML 문서 `color-scheme` 메타를 적용해 네이티브 `<select>` 드롭다운과 스크롤 기본 색상을 다크 모드로 맞춘다.
  - 미정의 상태였던 CSS 변수(`--cc-chrome`, `--cc-text-muted`, `--cc-text-primary`, `--cc-hover`, `--cc-border-strong`, `--cc-radius-md`)를 `:root`에 정의하고, 스타일시트 내 정의되지 않은 `--cc-*` 참조가 남지 않도록 정리한다.
  - `Debug Toolbar`, `Watch & MMIO`, `VerifyFeedbackCard`, `VerifyClearModal`, `Testbed` 아날로그/EVSE 프리셋, `BuildPipelineOverlay`, `SpotlightOverlay`, 심볼 호버 툴팁 등 UI 크롬/카드에 하드코딩된 네이비(`#0f172a` / `#1e293b`) 및 네온 스카이(`#38bdf8`)를 기존 징크/스틸블루 토큰으로 통일한다. (단, `Testbed` PCB 솔더마스크 녹색 보드와 `Oscilloscope` 어두운 파형 화면은 계측 영역 특성에 맞게 유지한다.)
  - 모노스페이스 폰트 폴백을 `JetBrains Mono` 토큰으로 일원화하고, 클럭·사이클·전압(`mV`)·MMIO 16진수·상태바 수치에 `font-variant-numeric: tabular-nums`를 적용한다.
- **`E1` 슬림 캡슐 다크 스크롤바**:
  - `8px` 폭/높이, 투명 트랙 및 코너, `border-radius: 999px`와 `background-clip: content-box` 기반 캡슐형 반투명 썸(기본 은은함 → 스크롤 영역 호버 시 밝기 상승 → 썸 호버/드래그 시 스틸블루 강조)을 모든 스크롤 영역에 적용한다.
- **`A2` 단색 SVG 아이콘 & 상단 HUD 세그먼트 탭**:
  - 좌측 액티비티 바, 상단 HUD, 잠금 슬롯, 스포트라이트 재개 버튼, 문서 복사·데이터시트 읽는 법 버튼, 진단 퀵픽스, 테크 트리 보너스 배지, 홈 화면 배지의 OS 컬러 이모지를 `1.5px` 스트로크 단색 인라인 SVG(`aria-hidden="true"`)로 교체한다.
  - 상단 HUD 모드 전환 바는 대괄호(`[...]`)와 번호(`01·02·03`) 없이 `단색 SVG 아이콘 + 텍스트`(`Lab & Code`, `Build Pipeline`, `Tech Tree & Cert`)를 담은 세그먼트 컨트롤로 구성한다. 잠금 해제 전 `Build Pipeline`은 단색 자물쇠 SVG와 비활성(`disabled`) 상태를 유지한다.
  - 상단 HUD 우측 패널 토글(`Left`, `Bottom`, `Right`)도 단색 패널 분할 SVG 아이콘과 라벨로 통일하며 기존 토글·영속화 동작을 유지한다.
- **`B1` Testbed 우측 사이드바(`340px`) 배치 & 인터랙션**:
  - 4개 LED/AUX 표시부(`STATUS LED`, `FAULT LED`, `CONTACTOR COIL`, `AUX INPUT`)를 `2×2` 컴팩트 타일 그리드로 배치하고, 기존 `data-testid`·`data-on` 속성 및 Stage `0-1` 스포트라이트 타겟 연동을 유지한다.
  - `CP/PP` 아날로그 전압 프리셋과 `EVSE` 결함 주입 패널은 `340px` 사이드바에서 1열(`100%` 전체 폭) 카드로 확장하고, 주요 실행·채점·프리셋·탭 버튼에 `120ms` 호버/눌림(`translateY(1px)`) 피드백을 추가한다.
- **`C1` 미션 브리핑 중첩 테두리 다이어트**:
  - `미션 목표` 좌측 액센트 콜아웃은 유지하고, `제약 조건` 외곽 `1px` 박스, `미션 체크리스트` 항목별 `1px` 카드 테두리, 모든 힌트가 접혀 있을 때 표시되던 `1px dashed` 빈 힌트 안내 박스를 제거하여 여백과 하단 구분선 중심으로 정돈한다.
- **`D2` 홈 화면(좌측 정렬 메뉴 + 우측 오픈 여백)**:
  - 기존 징크/스틸블루 다크 테마를 유지하면서 좌측 정렬 열에 단색 볼트 SVG 배지, `CHARGE CRAFT` 타이틀, 소개 문구, 진행도 바 및 `Chapter Certification` 배지가 포함된 `이어하기` 세이브 카드, 2열 나란히 배치된 `새로 시작`/`종료` 버튼을 구성하고 우측 영역은 별도 카드 없이 여백으로 비워둔다.
  - 세이브 유무에 따른 `이어하기` 활성/비활성, `새로 시작` 초기화 확인 모달, `File > 홈 화면으로` 복귀 흐름을 100% 유지한다.
- **UI 용어 사전 동기화**:
  - 변경된 화면 라벨·아이콘·배치·인터랙션 상태를 `docs/ui-glossary.md`에 반영한다.

## Testing Decisions (테스트 결정사항)

- **검증 기준**: 내부 CSS 클래스 세부가 아닌 사용자 관점의 DOM 구조, 접근성 상태(`disabled`, `aria-pressed`), 인터랙션 흐름 및 스타일 토큰 무결성을 공개 인터페이스로 검증한다.
- **사전 합의된 테스트 심(Pre-agreed Seams)**:
  1. **`WorkbenchShell` 통합 렌더러 테스트 심** (`WorkbenchShell` + `InMemoryStorage` 브리지, Testing Library + jsdom):
     - Catches: 상단 HUD 모드 전환·잠금 상태·패널 토글 동작, 단색 SVG 전환 후 버튼 접근성 이름 및 상태 동기화, `Testbed` 4개 LED/AUX 상태(`data-testid`/`data-on`)·아날로그/EVSE 결함 주입 조작, `MissionBriefingPanel` 체크리스트·힌트 토글, Stage `0-1` 스포트라이트 타겟 매칭 회귀.
     - Misses: 실제 브라우저 픽셀 렌더링, 스크롤바 시각 외형, CSS `:hover` 시각 전환.
  2. **`App` 홈 화면 진입·전환 통합 테스트 심** (`App` + `InMemoryStorage` 브리지, Testing Library + jsdom):
     - Catches: 세이브 유무에 따른 `HomeScreen` `이어하기` 활성/비활성·진행도 요약·`Chapter Certification` 배지 노출, `새로 시작` 초기화 확인 모달, `Tech Tree` 진입 및 `File > 홈 화면으로` 복귀 흐름 회귀.
     - Misses: 좌측 정렬 2열 그리드 여백 비율 등 실제 뷰포트 픽셀 레이아웃.
  3. **CSS 토큰 무결성 정적 검증 및 타입체크/빌드 심**:
     - Catches: 스타일시트 내 미정의 `--cc-*` 변수 참조 누락, TypeScript 타입 오류, Vite 프로덕션 번들링 실패.
     - Misses: 런타임 DOM 동작 및 사용자 상호작용.
- **참고할 기존 테스트 패턴(Prior art)**: 기존 렌더러 통합 테스트(`WorkbenchShell`, `HomeScreenLaunch`, `VerifyWorkflow`, `SpotlightWalkthrough`, `BuildPipelineOverlay`, `DatasheetAndBriefing`, `DocCopyButton`, `TestbedPcbBoard`).

## Out of Scope (범위 제외 사항)

- 기본 다크 테마 색상 팔레트 전면 교체(라이트 모드 및 다중 테마 전환기 도입 포함)
- VS Code 도킹 레이아웃 골격(플로팅 아일랜드 전환 등) 변경
- 시뮬레이션 엔진, 빌드 엔진, 커리큘럼 검증 시나리오 및 채점 로직 변경

## Further Notes (기타 참고사항)

- 도메인 어휘(`Testbed`, `Virtual MCU`, `Build Pipeline`, `Chapter Certification`, `Reference Manual`, `EVSE`)는 `GLOSSARY.md`를 따르고, 도킹 레이아웃 아키텍처(ADR-0008)를 유지한다.
- 각 티켓 구현 시 `GEMINI.md`의 TDD(Red-Green-Refactor) 원칙을 준수한다.
