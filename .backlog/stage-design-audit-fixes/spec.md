# Spec: Stage Design Audit Fixes (All 25 Stages)

## Problem Statement (문제 정의)

전 25개 스테이지(`0-1` ~ `ch5-cert`)에 대한 블라인드 플레이테스트와 `design-charge-craft-content` 기준 교차 감사 결과, 다음과 같은 구조적·콘텐츠·UI 결함이 확인되었다:

1. **누적 회귀 오경보 모순**: `1-4` 이후 `<mcu.h>` 사용 시 `1-1~1-3` 누적 회귀가 실패해 `Ch 1 Certified` 이후에도 `회귀 경고: 1-1, 1-2, 1-3`가 영구 잔류하며, `3-1`(50% 듀티)과 `3-2+`(32A 53.3% 듀티)의 충돌로 `Ch 3 Certified` 이후에도 `회귀 경고: 3-1`이 해소되지 않는다.
2. **Stage `3-1` 학습 축 혼재 및 인게임 자족 결함**: `3-1`은 `Makefile` SSOT와 `stale .o` 1축을 다루는 스테이지임에도, 아직 해금되지 않은 IEC 61851-1 CP/PP 규격(`State C +6V` & 유효 PP 시 `CONTACTOR_COIL` 여자)을 검증하여 유일한 인게임 자족(Zero-Outside-Knowledge) 결함을 유발한다.
3. **보너스 `b2` 무수정 즉시 PASS 버그**: `3-1`에서 `b2`로 자연 진입 시 `b2_sram_lab` 모듈이 `Makefile` 빌드 대상에 포함되지 않아 80 KB 오버플로 버퍼를 수정하지 않아도 Verify가 `PASS 1/1`로 통과한다.
4. **검증 시나리오 허점**: `3-2`/`ch3-cert`에서 디바운싱 없는 코드가 `200 µs CP 스파이크 글리치 디바운싱`을 통과하고, `ch4-cert` 브리핑 제약 1번("1단계 일시 오류는 State A 복귀 시 해제")을 위반해 영구 `Fault Latch`를 걸어도 `11/11 PASS`가 된다.
5. **인게임 문서·힌트·해금 불일치**: `Reference Manual`에 상태 전이 Mermaid 다이어그램이 전무하고, `1-5`~`2-4` 7개 스테이지 3단계 힌트가 의사코드 대신 정답 C 코드를 직접 노출하며, `1-4` `INT32_MIN` 가이드가 부족하다. 또한 문서·라벨 오기 4건, 보너스/FPU 해금 `rank` 누수, `1-5` `concept-soft-float`의 잠긴 매뉴얼 딥링크, 브리핑 하단 퀵링크(`GPIO 데이터시트 바로가기`) 고정이 확인되었다.
6. **오버레이·스포트라이트 레이아웃 클리핑**: `TechTreeOverlay` 및 `BuildPipelineOverlay` 상단 헤더가 `Top HUD`에 가려 잘리고 하단 띠가 노출되며, `0-1` `SpotlightOverlay` 4·5단계 말풍선이 컷아웃과 겹치거나 뷰포트 하단으로 클리핑(`viewport_clip`)된다.
7. **챕터 단위 골든 시드 뭉뚱그림**: 일부 중간 스테이지가 챕터 통합 골든 시드를 공유해 `--seed-stage` 단독 진입 시 이미 해당 챕터 해답이 들어있는 상태로 시작된다.

## Solution (해결 방안)

단일 지속 워크스페이스(`ADR-0002`), 결정론적 Lockstep 시뮬레이션(`ADR-0003`), 경량 `Makefile` SSOT(`ADR-0004`) 및 `design-charge-craft-content` 5대 불변식을 준수하면서, 위 12개 High·Medium 이슈를 7개의 독립적인 수직 슬라이스 티켓으로 분해해 해결한다. 각 슬라이스는 회귀 실행기, 검증 시나리오, `Reference Manual`·`MissionBriefingPanel`·해금 정책, 오버레이/스포트라이트 레이아웃, 점진적 골든 시드까지 엔드투엔드로 수정·검증한다.

## User Stories (사용자 스토리)

1. As a learner in `1-4` ~ `ch1-cert`, I want my `<mcu.h>`-based Ch 1 firmware to pass cumulative regression checks for `1-1` ~ `1-3` without false warnings, so that `Ch 1 Certified` reflects a clean single codebase.
2. As a learner in `3-1`, I want `3-1` to focus strictly on `Makefile` SSOT and `stale .o` without requiring locked IEC CP/PP `State C` rules or clashing with `3-2+` 53.3% duty, so that every stage obeys `1 stage = 1 new learning axis` and Zero-Outside-Knowledge.
3. As a learner in bonus `b2`, I want unmodified 80 KB SRAM overflow code to fail linking with `ld.lld` RAM overflow diagnostics instead of passing silently, so that I actually diagnose and optimize `.bss` memory usage.
4. As a learner in `3-2`, `ch3-cert`, and `ch4-cert`, I want non-debounced glitch handling and misclassified Tier-1 permanent latching to fail Verification Scenarios, so that my firmware safety invariants match the specification.
5. As a learner reading `Reference Manual` and `Briefing` hints, I want Mermaid state diagrams for CP/Fault Latch/EVSE FSM, pseudocode-only Tier-3 hints, and `INT32_MIN` conversion guidance, so that I can learn concepts without outside knowledge or copy-paste spoilers.
6. As a learner navigating curriculum docs and `MissionBriefingPanel`, I want accurate labels, properly isolated bonus/FPU unlocks, valid concept-to-manual links, and stage-specific datasheet quick-links, so that I never hit wrong titles or locked dead-ends.
7. As a learner using `TechTreeOverlay`, `BuildPipelineOverlay`, and `0-1` `SpotlightOverlay`, I want headers, buttons, and walkthrough tooltips to fit cleanly inside the viewport without HUD clipping or cutout occlusion, so that the workbench remains readable.
8. As a playtester or developer seeding any stage via `--seed-stage`, I want each stage to start with incremental prior-stage firmware rather than future-stage solutions, so that every stage can be independently playtested and verified.

## Implementation Decisions (구현 결정사항)

- **누적 회귀 컨텍스트 정합화**: Ch 1 누적 회귀 실행 시 현재 플레이어가 도달한 상위 오버레이 티어(`<mcu.h>` 마운트)와 Build 1단계 호환 하네스가 충돌하지 않도록 회귀 빌드 컨텍스트를 정합화한다.
- **Stage `3-1` / `b2` 채점 경계 분리**: `3-1` 물리 핀 시나리오는 `Makefile` SSOT + `stale .o` 검증(1 kHz PWM·`STATUS_LED`)으로 단순화하고 `State C` 코일 검증은 `3-2`로 일원화하며, `3-1`과 `3-2+`의 듀티 충돌을 제거한다(`scenarioRev` 증가). `b2`는 진입 시 `b2_sram_lab`이 `Makefile` 빌드·링크 대상에 반영되거나 Verify 전 링크 포함 사전 검증을 수행해 무수정 통과를 차단한다.
- **검증 시나리오 강화 및 `scenarioRev` 갱신**: `3-2`/`ch3-cert` 글리치 시나리오에 글리치 윈도우 동안 `CONTACTOR_COIL`·`FAULT_LED` 불변식을 검증하도록 강화하고, `ch4-cert`에 1단계 일시 오류 `State A` 복구 시나리오를 추가해 브리핑 제약 1번과 일치시킨다(개정된 스테이지는 `scenarioRev` 증가).
- **문서·힌트·해금 모델 정비**:
  - `ManualSection` 데이터 모델에 선택적 Mermaid 다이어그램 필드를 추가하고 `SectionDetailView`의 `MermaidDiagramView` 및 마크다운 복사 포매터와 연결한다.
  - `1-5`~`2-4` 3단계 힌트는 정답 C 코드 대신 의사코드/구조 스케치로 재작성하고, `C & Build Guide`에 `INT32_MIN` 부호 오버플로 회피 가이드를 보강한다.
  - 오기 4건(`ch2-cert` 힌트 파일명, `testbed-1-1` 제목, Ch 4 제목, Explorer `Makefile` 잠금 라벨)을 정정하고, 보너스(`b1`/`b2`/`b3`) 및 FPU 옵션 해금이 선형 `rank`로 누수되지 않도록 정책 평가 함수를 수정한다. `1-5` `concept-soft-float`의 연결 문서 해금 시점을 정합화한다.
  - `MissionBriefingPanel` 하단 데이터시트 바로가기 버튼의 라벨과 딥링크 대상을 각 스테이지의 `defaultManualSectionId`에 따라 동적으로 매핑한다.
- **UI 레이아웃 및 `docs/ui-glossary.md` 동기화**: `TechTreeOverlay` 및 `BuildPipelineOverlay`의 상·하단 오프셋을 `TitleBar` + `Top HUD` + `StatusBar` 높이에 맞추고, `SpotlightOverlay` 4·5단계 말풍선 배치와 컷아웃 여백을 조정한다. 워크벤치 UI 라벨·동작 변경은 `docs/ui-glossary.md`에 동시 반영한다.
- **점진적 골든 시드 분리**: 챕터 단위로 묶여 있는 골든 시드를 스테이지별 점진적 시드로 분리하여 `--seed-stage <id>` 진입 시 직전 스테이지까지 완료된 상태만 시드되도록 한다.

## Testing Decisions (테스트 결정사항)

- **검증 기준**: 내부 구현 세부가 아니라 빌드 결과, `Verification Scenario` 통과/실패, 회귀 판정, 매뉴얼 해금/렌더링, 레이아웃 좌표 및 실제 Electron UI 동작 등 외부 관찰 동작을 검증한다.
- **사전 합의된 테스트 심 (Pre-agreed Seams)**:
  1. **세션·검증 공개 Seam (`WorkspaceCampaignSession` + `VerificationRunner` / `PhysicalPinVerifier` + `BuildEngine`)**: Catches 실제 LLVM 빌드·링크, 누적 회귀 판정(`1-4`→`1-1~1-3`, `3-2+`→`3-1`), `b2` Makefile 미연동 오통과, `3-2` 글리치·`ch4-cert` 1단계 복구 시나리오 결함 / Misses 실제 Electron 창에서의 CSS `fixed`/`inset` 레이아웃 클리핑이나 시각적 겹침.
  2. **커리큘럼·정책 공개 Seam (`CurriculumRegistry` + `stagePolicyCatalog`)**: Catches 보너스/FPU 해금 격리, `ManualSection` Mermaid 데이터 및 마크다운 복사 출력, 힌트·오기·`defaultManualSectionId` 정합성 위반 / Misses UI 컴포넌트의 실제 렌더링 스타일이나 마우스/키보드 인터랙션.
  3. **워크벤치 UI 통합 Seam (`WorkbenchShell` / `FloatingDatasheet` / `MissionBriefingPanel` / `SpotlightOverlay` RTL + JSDOM)**: Catches 브리핑 동적 퀵링크 라벨·딥링크 전환, `SectionDetailView` 내 `MermaidDiagramView` 렌더링, 스포트라이트 말풍선 좌표·클리핑 회피 계산 회귀 / Misses JSDOM 레이아웃 엔진 한계로 인한 실제 Electron 뷰포트 픽셀 단위 오버레이 클리핑.
  4. **Electron 플레이테스트 시각·E2E Seam (`npm run playtest` / Playwright Electron `observe` + 스크린샷)**: Catches 실제 Electron 창에서의 `TechTreeOverlay`/`BuildPipelineOverlay` 상단 클리핑, `0-1` 스포트라이트 `viewport_clip`·겹침, 점진적 `--seed-stage` 진입 및 블라인드 자족 완주 여부 / Misses 실행 비용이 높아 세부 단위 엣지 케이스 전수 검증에는 부적합.
- **참고할 기존 테스트 패턴 (Prior Art)**: 기존 코어 회귀 스위트(Ch 1~5 시나리오·골든 회귀 테스트), `CurriculumRegistry`/`StagePolicyCatalog` 단위 테스트, `SpotlightWalkthrough`/`TechTreeOverlay`/`DatasheetAndBriefing` 렌더러 테스트, Electron 플레이테스트 CLI 검증 흐름.

## Out of Scope (범위 제외 사항)

다음 Low 우선순위 폴리시 5건은 이번 스펙 범위에서 제외하며 별도 후속 패스로 다룬다:
- `TestbedStage` 우측 헤더(`TESTBED // STAGE ...`, `? 사용법`) 2~3줄 줄바꿈 방지
- 하단 `StatusBar` `Flash -- · SRAM --`의 Makefile 빌드 실측 바이트 연동
- `2-4`/`b3` 진단 카드 수치 10진수 병기 및 모듈 대상 스테이지 런타임 진단 파일명 표기 개선
- `2-1` `c-preprocess` 딥링크 연결 및 스테이지 전환 시 Testbed 이전 상태 자동 리셋
- Ch 3~5 오버레이 계약 헤더 정리 및 `ch1-cert` 타이틀 번호 접두사 통일

## Further Notes (기타 참고사항)

- 모든 도메인 용어는 `GLOSSARY.md`를, UI 대표 용어는 `docs/ui-glossary.md`를 따른다.
- 모든 시나리오 개정 및 콘텐츠 변경 완료 후에는 `design-charge-craft-content` 4단계에 따라 `playtest-charge-craft` 블라인드 플레이테스트로 최종 검증한다.
