# Changelog

모든 주요 변경사항은 이 파일에 기록됩니다.
이 프로젝트는 [Semantic Versioning](https://semver.org/lang/ko/) 및 [Keep a Changelog](https://keepachangelog.com/ko/1.1.0/) 표준을 준수합니다.

---

## [3.1.0] - 2027-01-01

### Added
- **모던 웹 UI 표준화 및 접근성 업그레이드**: 워크벤치 모달 7종을 네이티브 `<dialog>` Top Layer(포커스 트랩·배경 `inert`·`Esc`/외부 닫기·포커스 복귀)로 전환하고, `DiagnosticsDrawer` 8개 탭의 WAI-ARIA `tablist`/`tab`/`tabpanel`·로빙 방향키·가로 스크롤 페이드·잠긴 탭 접근성과 진단 카드 키보드 인터랙션을 적용했으며, 인라인 개념 팝오버(`popover="auto"` + `@supports` CSS Anchor Positioning)·스포트라이트 투어 Top Layer 현대화, 시맨틱 스티키 테이블(`<caption>`·`<th scope="col">`·`@container`)·오프스크린 `content-visibility: auto`, 3:1 고대비 스크롤바(`prefers-contrast: more`) 및 개별 `prefers-reduced-motion` 지원을 추가 ([상세 스펙](.backlog/done/modern-web-ui-and-accessibility-upgrade/spec.md))
- **단일 MMIO 레지스터 카탈로그 및 Ch 3~8 `Snapshot Cursor` 전체 이력 복원**: Ch 0~8 전 주변장치(`SYS`~`PLC0` L2/TCP)를 단일 선언형 MMIO 레지스터 디스크립터 카탈로그로 통합하고 Zero-GC `Uint32Array` 인덱스 기반 `SnapshotRingBuffer`를 확장해 오실로스코프 과거 시점 조회 시 `TIM0_IC`·`EXTI`·`WDT`·`CAN0`·`PLC0`·`S2 Switch`·`Inlet Lock` 레지스터와 플랜트 결함 이력을 정확히 복원하며 `Watch & MMIO` 패널과 `MmioBitfields`를 카탈로그 파생으로 일원화 ([상세 스펙](.backlog/done/mmio-register-catalog-and-ring-snapshot/spec.md))
- **macOS (`arm64`/`x64`) LLVM 사이드카 자동 설치 지원**: `scripts/setup-llvm-sidecar.mjs`가 macOS Apple Silicon 및 Intel 환경용 LLVM 바이너리 아카이브를 자동 다운로드·설치하도록 확장

### Changed
- **`TestbedPlant` 심 분리 및 통합 Testbed 자극 패치·스테이지 프리셋**: 온칩 `Virtual MCU`와 오프칩 물리 플랜트·프로토콜 피어(`CAN-FD`·SLAC·SDP·V2G) 및 교차 안전 인터락을 깊은 `TestbedPlant` 모듈로 분리하고, 수동 `Sandbox` 제어·스테이지 진입 프리셋·자동 `Verification Scenario` 입력을 단일 Testbed 자극 패치 심으로 통합 ([상세 스펙](.backlog/done/sim-stimulus-telemetry-and-plant-seam/spec.md))
- **단일 Curriculum 카탈로그 통합 및 `VerificationRunner` 심화**: 40개 스테이지/챕터 메타데이터·오버레이 티어·테크 트리 슬롯·다음 스테이지 추천을 단일 선언형 카탈로그로 통합하고 `Reference Manual` 데이터와 챕터별 `Verification Scenario` 카탈로그를 분리했으며, Ch 1~8 동적 챕터 회귀 도출·공통 HardFault 진단 빌더·서브시스템별 관측 매처로 `VerificationRunner`를 심화 ([상세 스펙](.backlog/done/curriculum-catalog-and-verifier-deepening/spec.md))
- **헤드리스 Workbench 런타임 심화 및 `core` 단방향 계층 복원**: `src/core`의 `main`/`renderer` 역참조를 제거하고 AST 경계 가드 및 `tsconfig.core.json` 타입체크를 추가했으며, 시뮬레이션 텔레메트리·빌드/디버그·단일 리셋 전이·보조 창(Pop-out) 동기화 상태 머신을 헤드리스 런타임으로 흡수해 `WorkbenchShell`과 `AuxiliaryWindowView`를 얇은 뷰 바인딩으로 정리 ([상세 스펙](.backlog/done/headless-workbench-runtime-and-core-layering/spec.md))

### Fixed
- **Worker 경유 V2G/SDP/TCP 실시간 텔레메트리 유실 및 브레이크포인트 락스텝 중단 수정**: 구조화 스냅샷 전달로 `Sandbox Run` 중 `SECC V2G`·`SDP`·`PLC0` TCP·DC HV Bus 상태 누락을 해소하고, 브레이크포인트 활성 시 `CAN-FD`/V2G 응답 스케줄링이 생략되던 문제와 `getSnapshot()` 읽기 시 상태 변이 부작용을 수정 ([상세 스펙](.backlog/done/sim-stimulus-telemetry-and-plant-seam/spec.md))
- **`Snapshot Cursor` 과거 조회 시 실시간 상태 누수 제거**: `getSnapshotAtCycle()`이 링버퍼에 저장된 과거 스냅샷만 복원하고 현재 주변장치 상태를 참조하지 않도록 수정 ([상세 스펙](.backlog/done/mmio-register-catalog-and-ring-snapshot/spec.md))
- **한국어 IME 조합 중 `Enter` 조기 제출 방지**: 탐색기 인라인 생성/이름변경, 홈 새 세이브 생성, 세이브 관리 이름 변경 입력에 `isComposing`/`keyCode === 229` 가드 및 명시적 폼 제출 구조를 적용 ([상세 스펙](.backlog/done/modern-web-ui-and-accessibility-upgrade/spec.md))
- **DWARF HardFault 점프 경로 정규화 및 Ch 6~8 `Chapter Certification` 회귀 정책 정렬**: HardFault 진단 클릭 시 DWARF 상대 경로를 워크스페이스 경로로 정규화해 에디터 이동이 실패하던 문제를 수정하고, Ch 6~8 `ch*-cert`의 `regressionGroup` 정책을 Ch 1~5와 동일하게 정렬
- **자동 저장 완료 전 미저장(`dirty`) 표시 조기 해제 및 macOS Electron E2E 전체 선택 단축키 수정**: `WorkspaceCampaignSession.persistNow()`가 `saveWorkspace` 완료 응답 이후에만 저장된 리비전의 `dirtyPaths`를 해제하도록 보강하고, Electron E2E/플레이테스트 에디터 헬퍼의 전체 선택 키를 크로스플랫폼 `ControlOrMeta+a`로 전환

## [3.0.0] - 2026-12-14

### Added
- **Ch 4~5 차량용 CAN-FD · DBC 매트릭스 · AUTOSAR E2E Profile 5 · EVCC AC 완속 통합**: `CAN0` 64B CAN-FD 주변장치와 하단 `CAN-FD` 모니터 탭(`4-1`), 차량 CAN-FD DBC 매트릭스 및 보너스 `B4` Packed Struct(`4-2`, `b4`), AUTOSAR E2E Profile 5(CRC-16·Alive Counter·결함 주입 UI)(`4-3`, `ch4-cert`), EVCC 안전 인터록(과온도·Gear P·CP 손실)·WDT/2-Tier Fault Latch·AC 완속 통합(`5-1`~`5-3`, `ch5-cert`) 추가 ([상세 스펙](.backlog/done/m6-evcc-inlet-canfd-e2e-ac/spec.md))
- **Ch 6~7 EVCC PLC · ISO 15118-3 SLAC · IPv6/UDP SDP · V2G EXI EIM**: `PLC0` L2 FIFO 주변장치·CP 5% HLC 분기·하단 `PLC / V2G` 분석기 탭(`6-1`), Ethernet II/HomePlug MME(`0x88E1`) 코덱(`6-2`), ISO 15118-3 SLAC 이니시에이터 및 크로스토크 주입(`6-3`, `ch6-cert`), IPv6/UDP SDP 응답기 및 보너스 `B5` 링버퍼 ISR(`7-1`, `b5`), `PLC0` TCP 소켓·`<v2g_exi.h>`·SECC V2G EIM 응답기(`7-2`, `ch7-cert`) 추가 ([상세 스펙](.backlog/done/m7-evcc-plc-slac-sdp-v2g/spec.md))
- **Ch 8 EVCC DC 급속 충전 마스터 및 Final EVCC Master Cert (`ch8-cert`)**: DC 고전압(HV) 버스 모델·`<v2g_exi.h>` DC 코덱·Testbed HV UI 및 CableCheck(`8-1`), PreCharge ±20V 릴레이 폐쇄 가드·CurrentDemand 브리지·Testbed 스톨 토글(`8-2`), `<5A` 전류 감쇠·WeldingDetection·`<60V` 방전·비상 정지(`8-3`), AC 완속 + DC 급속 + 크로스토크 SLAC/SDP + CAN-FD E2E + `<60V` 언락 인터록을 단일 ELF로 검증하는 `ch8-cert` 추가(총 40개 플레이 가능 스테이지) ([상세 스펙](.backlog/done/m8-evcc-dc-fast-charge-master/spec.md))

### Changed
- **EVSE → EVCC 도메인 전면 전환 및 세이브 스키마 `v5` 마이그레이션**: ADR-0011 기준으로 도메인 용어·Ch 0~2 핀 할당·`TIM0` 입력 캡처(Input Capture) 및 Ch 3 EVCC 인렛/래치 커리큘럼·Testbed UI·`docs/ui-glossary.md`를 EVCC 차량 측 제어기 기준으로 개편하고 세이브 `v5` 자동 마이그레이션을 도입 ([상세 스펙](.backlog/done/m6-evcc-inlet-canfd-e2e-ac/spec.md))
- **테스트 스위트 성능·안정성 최적화**: Vitest `unit` / `e2e` / `build-isolation` 프로젝트 격리 및 `promo` 빌드 검증 분리, 독립 C 컴파일 단계 제한 동시성 병렬화, Ch 4/Ch 5 `IncrementalBuildCache` 재사용 및 Electron 워크벤치 스모크 세션 통합 적용 ([상세 스펙](.backlog/done/test-suite-performance-and-stability/spec.md))

### Fixed
- **Windows 자식 프로세스 콘솔 창 숨김**: Windows 환경에서 `child_process` 스폰 시 순간적으로 콘솔 창이 표시되던 문제 수정 (`windowsHide: true`)

## [2.9.0] - 2026-12-13

### Added
- **Reference Manual 인라인 Mermaid 상태 전이 다이어그램**: `ManualSection`에 선택적 Mermaid 다이어그램 스키마를 도입하고 공용 `MermaidZoomControls`와 함께 인라인 렌더링 및 Markdown 복사(` ```mermaid `)를 지원하며, `iec-cp-states`·`iec-fault-latch`·`iec-evse-state-machine` 섹션에 IEC 상태 전이도를 수록 ([상세 스펙](.backlog/done/stage-design-audit-fixes/spec.md))
- **Mission Briefing 동적 데이터시트 퀵링크**: `MissionBriefingPanel` 하단 데이터시트 바로가기 버튼이 항상 GPIO 문서로 고정되지 않고 각 스테이지의 `defaultManualSectionId`에 맞는 문서 라벨과 딥링크를 동적으로 표시·이동하도록 개선 ([상세 스펙](.backlog/done/stage-design-audit-fixes/spec.md))

### Changed
- **Stage `3-1` 1축 정합화 및 힌트·가이드 정비**: `3-1` 검증 시나리오와 브리핑·체크리스트에서 미해금 IEC `State C` 규칙을 제거해 `Makefile` SSOT·`stale .o` 1축(1 kHz PWM·`STATUS_LED`)에 집중하고 `scenarioRev: 2`로 상향했으며, `1-5`~`2-4` 7개 스테이지의 3단계 힌트를 의사코드 스케치로 통일하고 `C & Build Guide`에 `uart0_put_dec` `INT32_MIN` 부호 오버플로 회피 가이드를 보강 ([상세 스펙](.backlog/done/stage-design-audit-fixes/spec.md))
- **점진적 골든 시드 분리 및 블라인드 플레이테스트 하네스 강화**: 챕터 단위 골든 시드를 중간 스테이지·`ch5-cert`별 점진적 시드로 분리해 `--seed-stage <id>` 진입 시 모든 스테이지가 미해결 상태로 시작되도록 보장 ([상세 스펙](.backlog/done/stage-design-audit-fixes/spec.md))

### Fixed
- **Ch 1 누적 회귀 오경보 해소**: `1-4`~`ch1-cert`에서 `<mcu.h>` 포함 펌웨어를 검증·회귀 재검사할 때 최고 해금 스테이지의 `overlayStageId`를 적용해 선행 `1-1`~`1-3`에서 헤더 불일치로 영구 `needs_reverify` 경고가 발생하던 문제 수정 ([상세 스펙](.backlog/done/stage-design-audit-fixes/spec.md))
- **Bonus `b2` Makefile 링크 검증 및 검증 시나리오 허점 보강**: `b2`에서 `src/b2_sram_lab.c` 링크 누락 시 즉시 PASS되던 버그를 차단하고, `3-2`·`ch3-cert`의 200 µs CP 글리치 시나리오가 디바운싱 없는 오답을 확실히 실패 처리하도록 관찰 구간을 확장했으며, `ch4-cert`에 1단계 일시 오류 `State A` 복구 검증 시나리오를 추가(`scenarioRev: 2`) ([상세 스펙](.backlog/done/stage-design-audit-fixes/spec.md))
- **커리큘럼 오기 수정 및 보너스·FPU 해금 격리**: `ch2-cert` 힌트 파일명·`testbed-1-1` 제목·Ch 4 제목·Explorer 잠긴 `Makefile` 라벨 오기 4건을 수정하고, 보너스 스테이지(`b1`~`b3`) 전용 매뉴얼·개념·FPU 옵션이 선형 `rank`로 누수 해금되지 않도록 격리했으며 `1-5` `concept-soft-float` 딥링크가 해금된 `c-fpu-guide`를 열도록 정합화 ([상세 스펙](.backlog/done/stage-design-audit-fixes/spec.md))
- **오버레이 클리핑 및 Stage `0-1` 스포트라이트 배치 수정**: `TechTreeOverlay`와 `BuildPipelineOverlay`를 `.cc-docked-body` 내부(`inset: 0`)에 수용해 상단 헤더 클리핑·하단 스트립 노출을 제거하고, `SpotlightOverlay` 말풍선 실측 크기 측정과 최소 겹침 배치를 적용해 4·5단계 컷아웃 겹침 및 뷰포트 클리핑을 해소 ([상세 스펙](.backlog/done/stage-design-audit-fixes/spec.md))

## [2.8.1] - 2026-12-13

### Fixed
- **플레이테스트 데몬 CI 포인터 차단 판정 보강**: 느린 Windows CI 환경에서 모달(`StageGoalDialog`)에 가려진 에디터 액션이 히트 테스트 전 actionability 대기 타임아웃으로 실패할 때도 `elementFromPoint`로 차단 요소를 감지해 HTTP `409`(`intercepted: true`)를 일관되게 반환하도록 수정하고 관련 타임아웃·단위 테스트를 보강

## [2.8.0] - 2026-12-13

### Added
- **마크다운 설계 메모 워크스페이스(`docs/`) · 2모드 에디터 · 인라인 Mermaid 다이어그램**: C 빌드 파이프라인과 마일스톤 스냅샷에서 완전히 격리된 보호 폴더 `docs/`와 초기 `docs/memo.md` 시드를 신설하고, Tiptap v3 기반 `위지윅`/`Raw` 2모드 마크다운 에디터(서식 툴바·GFM 표 컨텍스트 편집), 다크 테마 인라인 Mermaid 다이어그램 블록(`DOMPurify`·줌/팬/리사이즈·문법 오류 직전 SVG 보존), 전체 파일 검색(`Raw` 자동 점프) 및 보조 창 팝아웃 양방향 동기화를 통합 ([상세 스펙](.backlog/done/markdown-memo-editor-docs/spec.md))
- **Testbed Verify 실시간 진행률 · 시나리오 순차 재생 · 라이브 보드 동기화**: `Verify` 실행 즉시 `BUILDING` 상태 카드를 열어 `verifyRunId` 스코프 IPC로 빌드 단계(`makefile`/`compile`/`link`)를 실시간 스트리밍하고, 시나리오별 `SimulationSnapshot` 캡처·인라인 실패 요약과 함께 실행된 시나리오를 순차 점등하며 `TestbedPcbBoard`·LED·전압·클럭을 실시간 동기화 ([상세 스펙](.backlog/done/testbed-verify-progress-ui/spec.md))
- **보조 창(Pop-out) C 언어 인텔리전스 · 진단 패리티**: 별도 Electron 보조 창으로 분리된 C/H 파일 탭에서도 메인 에디터와 동일한 인라인 진단 물결 밑줄, 심볼/진단 통합 호버 카드, 워크스페이스 심볼/`#include` 자동완성, `F12`/`Ctrl+클릭` 정의 이동, `Shift+F12` 레퍼런스 Peek 오버레이 및 타 파일/보조 창 포커스 내비게이션을 제공 ([상세 스펙](.backlog/done/c-language-intelligence-module/spec.md))
- **Electron 런타임 E2E 스모크 스위트 · 블라인드 AI 플레이테스트 하네스**: 격리된 `userData`·헤드리스 창 모드 기반 Playwright Electron 스모크 테스트(`npm run test:electron`)를 릴리즈 게이트에 통합하고, 스테이지 시드 빌더·인터랙티브 플레이테스트 데몬/CLI(`npm run playtest`)·제로 스포일러 UI 옵저버·`playtest-charge-craft` 스킬을 추가 ([상세 스펙](.backlog/done/electron-e2e-and-ai-playtest/spec.md))

### Changed
- **핵심 아키텍처 심화 및 상태·빌드·저장 경계 통합**:
  - 헤드리스 `WorkspaceCampaignSession`을 도입해 VFS·도킹 레이아웃·브레이크포인트·스테이지 전환·백그라운드 회귀 재검증을 원자적으로 통합하고 `WorkbenchShell`·`ExplorerSidebar`를 마이그레이션 ([상세 스펙](.backlog/done/workspace-campaign-session/spec.md))
  - 명시적 `ToolchainActionPlan` 경계를 도입해 Stage 4 Makefile 커스텀 `.o` 경로·플래그 충실도를 보장하고 레거시 단일 아티팩트/캐시 배관을 제거 ([상세 스펙](.backlog/done/build-pipeline-planner-and-executor-seam/spec.md))
  - 선언적 `stagePolicyCatalog`로 스테이지별 오버레이·빌드·스냅샷·회귀·해금 정책과 Stage 3-1 `buildVerify` 검증을 단일화 ([상세 스펙](.backlog/done/curriculum-stage-policy-catalog/spec.md))
  - `StorageBackend` 포트 추출, V4 `SaveDirectoryStore` 중심 ZIP 내보내기/가져오기 통합, 델타 파일/스냅샷 동기화(`mtimeSeq` 보존), IPC 채널 1:1 패리티 검증 및 non-optional `WorkspaceBridgeApi` 강제를 완료하고 레거시 플로팅/V3 퍼시스턴스 API를 제거 ([V4 저장소 통합](.backlog/done/v4-save-repository-consolidation/spec.md), [워크스페이스 경계·델타 저장](.backlog/done/strict-workspace-seam-and-delta-save/spec.md))

### Fixed
- **CodeMirror 에디터 폰트 합자(Ligatures) 비활성화**: `font-variant-ligatures: none`을 적용해 `!=`, `<=`, `>=` 등 C 연산자가 합자 글리프로 변형되지 않고 원문 ASCII 문자 그대로 표시되도록 수정
- **커리큘럼 모듈 순환 참조 해소**: `starterFiles`와 `stagePolicyCatalog` 간의 순환 임포트 제거

## [2.7.0] - 2026-12-09

### Added
- **VS Code 스타일 에디터 인텔리전스(Editor Intelligence) 7종**: `@lezer/cpp` AST 파서·전처리기 스캐너 기반 순수 TypeScript C 심볼 인덱서를 구축해 ① 정의로 이동(`Ctrl+클릭`/`F12`/우클릭, `.c` 구현↔`.h` 선언 토글 및 `#include` 공개 시스템 헤더 `Read-Only` 탭 열람), ② 레퍼런스 찾기 및 인에디터 Peek 오버레이(`Shift+F12`), ③ 탐색 히스토리 뒤로/앞으로(`Alt+←`/`Alt+→` 및 마우스 사이드 버튼), ④ 전체 파일 검색 사이드바(`Ctrl+Shift+F`, `Aa`/`\b`/`.*` 옵션 토글), ⑤ 마지막 빌드 인라인 진단 물결 밑줄(문서 편집 위치 추적), ⑥ 진단·C 심볼 시그니처 통합 호버 카드, ⑦ 워크스페이스 심볼 및 `#include` 헤더 자동완성을 `Stage 0-1`부터 상시 제공 ([상세 스펙](.backlog/done/vscode-editor-intelligence/spec.md))
- **Stage `1-1` `static inline` 학습 가이드 및 용어집 항목**: `C & Build Guide`에 헤더 함수 중복 정의 방지와 `#define` 매크로 대비 장점을 다루는 `c-static-inline` 매뉴얼 섹션 및 `concept-static-inline` 용어를 신설하고, `c-bitwise` 섹션과 Stage `1-1` 힌트에서 교차 참조 연결

### Changed
- **스테이지 전환 시 메인 에디터 시작 파일 자동 초기화**: 다른 스테이지로 전환할 때 메인 에디터를 단일 패인으로 초기화하고 해당 스테이지의 시작 파일(`initialEditorFile` 또는 `src/main.c`, 삭제·이름변경 시 안전 폴백)만 열도록 개선했으며, 동일 스테이지 재진입과 분리된 보조 창(`AuxiliaryWindowView`)은 기존 상태를 유지
- **에디터 역할 분리 및 UI 용어 사전 동기화**: 기존 코드 에디터의 정적 매뉴얼 심볼 툴팁(`ManualSymbolIndex`)을 제거해 에디터가 실제 코드 정의·진단 탐색에 집중하도록 정리하고, 신규 검색 사이드바·Peek 오버레이·호버 카드·`Read-Only` 탭 및 탭 초기화 동작을 `docs/ui-glossary.md`에 반영 ([상세 스펙](.backlog/done/vscode-editor-intelligence/spec.md))

## [2.6.0] - 2026-12-08

### Added
- **스테이지 진입 목표 설명 다이얼로그(`StageGoalDialog`)**: Stage `0-1`의 기존 `SpotlightOverlay` 온보딩은 유지하면서 `1-1`~`ch5-cert` 24개 전 스테이지(보너스 `b1`~`b3`, `Chapter Certification` 포함) 진입 시 전용 짧은 인트로(`headline`, `oneLiner`, 핵심 포인트 3줄, 목표 콜아웃)와 단일 기본 버튼(`미션 시작하기 →` / 클리어 재진입 시 `CLEARED` 배지 및 `확인`)을 표시하고, `Build Pipeline`/`Tech Tree` 단순 모드 복귀 시 재오픈을 방지하는 중앙 목표 다이얼로그 추가 ([상세 스펙](.backlog/done/stage-goal-dialog/spec.md))
- **공식 홍보 웹사이트 · 전용 `업데이트 소식` 페이지(`/changelog/`) · GitHub Pages 자동 배포**: Electron 데스크톱 번들과 완전 격리된 다크 에디토리얼 정적 멀티페이지(`promo:build`)를 구축해 4탭 UI 쇼케이스 슬롯, GitHub Releases `latest` API 기반 Windows 인스톨러(`.exe`) 직접 다운로드 및 SmartScreen 3단계 설치 안내, `CHANGELOG.md` 정제 파서 연동 전용 `/changelog/` 페이지, `master` 푸시 시 자동 배포되는 GitHub Actions 워크플로우(`.github/workflows/deploy-pages.yml`) 추가 ([상세 스펙](.backlog/done/promotional-page/spec.md))

### Changed
- **에디터 탭 타이포그래피 통일 · 에디터 연결형(Style A) UI · 2패인 포커스 구분**: 에디터 탭과 보조 창(`AuxiliaryWindowView`) 헤더 타이틀을 `Pretendard Variable`(`--cc-font-ui`, `12.5px`) 및 `210px` 1줄 말줄임으로 통일하고, `.c`/`.h`/`Makefile`/일반 파일·`Reference Manual` 문서·`Oscilloscope` 구분 순수 벡터 SVG 아이콘, 상단 `2px` 스틸블루 액센트와 바닥선 없는 연결형 활성 탭, 비활성 탭 호버 닫기 버튼 노출, 2패인 비활성 패인 액센트 톤다운을 적용하며 `docs/ui-glossary.md`를 최신화 ([상세 스펙](.backlog/done/editor-tab-font-redesign/spec.md))

## [2.5.0] - 2026-12-08

### Added
- **다중 세이브 프로필 · 디렉토리 저장 구조(`v4`) · 선언적 마이그레이션**: 세이브별 독립 디렉토리(`saves/<saveId>/`, `files/` SSOT, `circuits/` 확장 슬롯)와 순차 마이그레이션 파이프라인(`v1→v2→v3→v4`, 사전 백업 및 상위 버전·손상 세이브 격리, ADR-0010), 홈 화면 `세이브 관리` 모달(불러오기·이름 변경·복제·삭제·ZIP 내보내기/가져오기), 비파괴적 `새 세이브 시작` 모달 및 v1~v4 ZIP 백업 호환·안전한 가져오기 확인 모달 추가 ([상세 스펙](.backlog/done/multi-save-migration-system/spec.md))
- **게임 타이틀 홈 화면(`HomeScreen`) & 인게임 복귀 흐름**: 앱 실행 시 최근 세이브 요약·진행도 바·최신 `Chapter Certification` 배지를 표시하는 타이틀 홈 화면(`D2`)과 `이어하기`/`새로 시작`→테크 트리 진입 흐름, 인게임 `File > 홈 화면으로`·테크 트리 `[← 홈 화면]` 복귀 시 자동 저장 플러시·시뮬레이션 정지·보조 창 정리 기능 추가 ([상세 스펙](.backlog/done/gamified-home-screen-onboarding/spec.md))
- **RV32IM Soft-Float 런타임 · 선택적 RV32F 하드웨어 FPU · Ch 4 보너스 Stage `B3`**: 순수 RV32IM Soft-Float 빌트인 라이브러리(`libsoftfloat.a`) 및 `<float.h>`/`<math.h>` 헤더, 선택적 단정밀도 하드웨어 FPU(`-march=rv32imf -mabi=ilp32`)와 `crt0` ISR FPU 컨텍스트 보호(ADR-0009), 빌드 파이프라인 FPU/`-Wdouble-promotion` 플래그·`Soft-Float` 심볼 배지·`float`/`double` Watch 표시, Ch 4 보너스 스테이지 `B3` 및 S32K FPU 매뉴얼 추가 ([상세 스펙](.backlog/done/float-and-fpu-operations/spec.md))
- **Ch 1 Stage `1-1` 비트마스킹 공용 함수**: `include/bit_utils.h` 4종 공용 함수를 구현·검증하는 Stage `1-1` 및 자동 채점 하네스를 신설하고, 기존 Ch 1 스테이지를 `1-2`~`1-5`로 재번호화하며 `v2→v3` 세이브 자동 마이그레이션과 `1-2` 이중 해법(직접 비트 연산/`bit_utils.h` 재사용) 지원 추가 ([상세 스펙](.backlog/done/bitmask-common-functions/spec.md))
- **Verify 인라인 결과 카드 · 클리어 모달 · 백그라운드 누적 회귀 경고**: `Testbed` 인라인 `PASS`/`FAIL`/`BUILD ERROR` 결과 카드(코드 수정 시 `코드 수정됨 · 재검증 필요` stale 배지), `PASS` 클리어 모달과 다음 스테이지 이동 CTA, 백그라운드 누적 회귀 재검증(`needs_reverify`) 실시간 경고 배너 및 회귀 스테이지 바로가기 추가 ([상세 스펙](.backlog/done/verify-result-feedback/spec.md))

### Changed
- **앱 다크 테마 토큰 통일 · 단색 SVG 아이콘 · UI 크롬 폴리싱**: CSS 디자인 토큰 및 다크 `color-scheme`·E1 스크롤바를 통일하고 OS 이모지를 1.5px 단색 SVG 아이콘(`WorkbenchIcons`)으로 전면 교체했으며, A2 세그먼트 Top HUD·Testbed B1·Briefing C1·HomeScreen D2 레이아웃을 다듬고 `docs/ui-glossary.md`를 최신화 ([상세 스펙](.backlog/done/refine-app-theme/spec.md))
- **GPIO 데이터시트 정적화 및 `Watch & MMIO` 전체 주변장치 확장**: GPIO 데이터시트를 범용 16핀 명세·핀 할당 딥링크·정적 4레지스터 비트 레이아웃으로 분리하고 Live 표시를 제거하는 대신 하단 `Watch & MMIO` 패널을 전체 주변장치 레지스터로 확장 ([상세 스펙](.backlog/done/gpio-datasheet-refinement/spec.md))

## [2.4.1] - 2026-12-07

### Fixed
- **렌더러 유닛 테스트 비동기 경합 수정**: `SpotlightWalkthrough.test.tsx`와 `WorkbenchShell.test.tsx`에서 `CodeMirrorEditor` 마운트(`.cm-content`) 완료 전 `EditorView.findFromDOM`을 조회하던 타이밍 경합과 `BuildDiagnosticsDrawer.test.tsx`의 하단 패널 토글 경합을 수정해 CI 테스트 안정성 확보

## [2.4.0] - 2026-12-06

### Added
- **커스텀 32px 타이틀바 & `File`/`Help` 애플리케이션 메뉴바**: 메인 창과 보조 창에 다크 테마 32px 커스텀 타이틀바(`TitleBar`, `titleBarStyle: 'hidden'` + OS 창 제어 오버레이)를 적용하고, 메인 창 좌측 `File`(`종료`)·`Help`(`Docs & Help`, `업데이트 확인…`, `버전 정보`) 드롭다운 메뉴 및 앱 IPC(`APP_QUIT`, `APP_SHOW_VERSION`) 추가 ([상세 스펙](.backlog/done/titlebar-menu-and-update-ux/spec.md))
- **자동 업데이트 UX 개선 및 진행 피드백 일원화**: `Help > 업데이트 확인…` 메뉴와 업데이트 상태 머신을 연동해 백그라운드 진행 중 메뉴 비활성화·진행률 라벨 및 하단 `StatusBar` 자동 진행 인디케이터를 제공하고, 수동 확인 시 `source: 'manual'` 승격·`UpdateBanner` `isInstalling` 중복 클릭 방지·Windows NSIS 설치 진행 창 노출(`quitAndInstall(false, true)`) 적용 ([상세 스펙](.backlog/done/titlebar-menu-and-update-ux/spec.md))
- **에디터 탭 드래그 앤 드롭 2패인 분할 및 드래그 아웃 분리 피드백**: 단일 패인 에디터 본문 좌·우 가장자리 드래그 프리뷰 및 방향성 2패인 분할(단일 탭 복제 분할·다중 탭 이동 분할), 2패인 본문 드롭 이동, 탭 우클릭 `◫ 오른쪽으로 분할` 메뉴, 창 밖·상단 HUD·창 경계 드래그 시 `↗ 놓으면 새 창으로 분리` 안내 배지 및 최대화 창 경계 드롭 분리 추가 ([상세 스펙](.backlog/done/editor-tab-dnd-and-bar-cleanup/spec.md))
- **`Docs & Help` Markdown 클립보드 복사 버튼**: `Docs & Reference Manual` 탭에서 현재 문서를 Markdown 형식으로 변환해 클립보드에 복사할 수 있는 버튼 추가

### Changed
- **에디터 상단 바·HUD·상태바 크롬 정리 및 UI 용어 사전 동기화**: 에디터 상단 바 우측 중복 액션(`↗ 새 창으로 분리`, `Split`, `Build`, `.i Preview`, `Flash/SRAM` 배지)과 상단 HUD 업데이트 버튼·하단 상태바 버전 표시를 제거해 작업 공간을 정리하고, 모든 UI 변경 사항을 `docs/ui-glossary.md`에 반영 ([타이틀바 스펙](.backlog/done/titlebar-menu-and-update-ux/spec.md), [에디터 탭 스펙](.backlog/done/editor-tab-dnd-and-bar-cleanup/spec.md))

### Fixed
- **코드 에디터 `Tab` / `Shift+Tab` 들여쓰기 동작 수정**: `CodeMirrorEditor`에서 C/H 및 `Makefile` 모드에 맞는 `Tab` / `Shift+Tab` 들여쓰기·내어쓰기 처리 추가

## [2.3.0] - 2026-12-06

### Added
- **Stage `0-1` 중앙 웰컴 오리엔테이션 카드 & 7단계 맥락 중심 스포트라이트 온보딩**: 미클리어 Stage `0-1` 최초 진입 시 실습실 소개·3영역 안내·`STATUS LED` 목표를 담은 웰컴 카드(`welcome`)를 먼저 표시하고, `목표 부품 확인 → 브리핑 읽기 → GPIO 데이터시트 바로가기 → Pin 1 확인 → 코드 2줄 작성 → Sandbox Run → Verify`의 7단계 워크스루 및 이전/숨기기/상단 HUD 재개 흐름 추가 ([상세 스펙](.backlog/done/stage-0-onboarding-ux/spec.md))
- **스포트라이트 중첩 스크롤 실시간 추적 · 가시 영역 클리핑 · 위치 복귀 도우미**: 내부 스크롤 컨테이너(`MissionBriefingPanel`, `SectionDetailView` 등) 스크롤 시 트랜지션 지연 없이 컷아웃과 말풍선을 실시간 추적하고, 컨테이너 경계 클리핑·영역 이탈 시 `[↓ 하이라이트된 위치로 이동]` 복귀 버튼 및 단계 진입 시 자동 스크롤 추가 ([상세 스펙](.backlog/done/stage-0-onboarding-ux/spec.md))
- **스포트라이트 `[◫ 코드와 나란히 보기]` 2패인 분할 토글**: Step 4(`Pin 1` 확인)와 Step 5(코드 2줄 작성) 말풍선에서 좌측 `main.c` + 우측 `mcu-gpio` 2패인 분할 및 단일 탭 합치기를 즉시 전환할 수 있는 토글(`openSideBySideEditorTabs`, `mergeEditorPanesSelectingTab`) 추가 ([상세 스펙](.backlog/done/stage-0-onboarding-ux/spec.md))

### Changed
- **왼쪽 사이드바 `Briefing` 기본 오픈 및 UI 용어 사전 동기화**: 신규 기본 도킹 레이아웃 생성 및 스테이지 선택 전환 시 왼쪽 사이드바가 `Briefing` 뷰로 자동 열리도록 개선(저장된 워크스페이스 재오픈 시 기존 상태 유지)하고, Stage `0-1` 온보딩·스크롤 추적·2패인 분할 토글 변경 사항을 `docs/ui-glossary.md`에 반영 ([상세 스펙](.backlog/done/stage-0-onboarding-ux/spec.md))

## [2.2.0] - 2026-12-06

### Added
- **Stage `0-1` 입문 튜토리얼 & 5단계 스포트라이트 워크스루**: Chapter 0 단일 스테이지 `0-1`("첫 LED 켜기")과 전용 자동 채점 시나리오 2종을 신설하고, `0-1` 통과 시 `1-1` 해금 및 최초 `1-1` 진입 시 4개 함수 뼈대 스타터 자동 전환(기존 `1-1+` 워크스페이스 하위 호환 유지)과 5단계 인터랙티브 스포트라이트 오버레이(`SpotlightOverlay`, `← 이전`/`다음 →`/`투어 숨기기`/상단 HUD 재개 토글) 추가 ([상세 스펙](.backlog/done/gpio-tutorial-stage-guide/spec.md))
- **데이터시트 읽는 법 · GPIO 32비트 비트 다이어그램 · 필수 C 문법 가이드**: `Docs & Reference Manual` 본문 상단 접이식 「데이터시트 읽는 법」 4항목 가이드 및 레지스터 테이블 컬럼 헤더 툴팁, GPIO `DIR`/`OUT` 클릭형 32비트 시각 다이어그램(실시간 16진수·C 코드 갱신), `C & Build Guide` 필수 C 문법 입문 섹션 및 `MissionBriefingPanel` GPIO/C 문법 바로가기 버튼 추가 ([상세 스펙](.backlog/done/gpio-tutorial-stage-guide/spec.md))
- **Testbed 컨트롤 그룹 분리 및 `? 사용법` 미니 가이드**: `Testbed` 컨트롤 바를 `실험실 실행 (Sandbox)`과 `미션 채점 · 제출 (Verify)` 두 그룹으로 분리하고 버튼별 역할 설명 호버 툴팁과 헤더 접이식 `? 사용법` 2단계 안내 가이드 추가 ([상세 스펙](.backlog/done/gpio-tutorial-stage-guide/spec.md))
- **자동 업데이트 원클릭 설치 & 상단 HUD 업데이트 버튼**: 원클릭 업데이트 설치를 활성화하고 상단 HUD 우측에 수동 업데이트 확인 버튼(`↻ 업데이트 확인` / `확인 중…` / `Update`) 추가

### Changed
- **수동 업데이트 트리거 위치 및 UI 용어집 동기화**: 수동 업데이트 확인 버튼을 하단 `StatusBar` 버전 영역에서 상단 HUD 우측으로 이동하고, 신규 튜토리얼·스포트라이트·Testbed·데이터시트·업데이트 UI 변경 사항을 `docs/ui-glossary.md`에 반영 ([상세 스펙](.backlog/done/gpio-tutorial-stage-guide/spec.md))

### Fixed
- **Electron 샌드박스 프리로드 수정**: `src/main/preload.ts`의 샌드박스 환경 프리로드 동작 오류 수정

## [2.1.0] - 2026-12-05

### Added
- **Windows NSIS 설치파일 패키징 & GitHub Releases 퍼블리시**: 사용자 선택형 NSIS 마법사(`Charge-Craft-Setup-${version}.exe`, 설치 경로 선택·바탕화면/시작메뉴 바로가기·LLVM 사이드카 번들 포함) 및 GitHub Releases 퍼블리시 설정 추가 ([상세 스펙](.backlog/done/exe-installer-github-release/spec.md))
- **GitHub Actions 자동 릴리즈 파이프라인**: `v*` 태그 푸시 시 `windows-latest`에서 LLVM 사이드카 캐시·설치, 타입체크, 전체 테스트(`unit` + `e2e`), Electron 빌드, `CHANGELOG.md` 릴리즈 노트 자동 추출(`scripts/extract-release-notes.mjs`) 및 `.exe`·`.blockmap`·`latest.yml` 자동 업로드 워크플로우 추가 ([상세 스펙](.backlog/done/exe-installer-github-release/spec.md))
- **백그라운드 자동 업데이트 & 업데이트 UI**: `electron-updater` 기반 `AutoUpdateService` 상태 머신·IPC/Preload 계약, 앱 시작 시 무음 자동 확인 및 백그라운드 다운로드, 메인 `WorkbenchShell` 상단 슬림 `UpdateBanner`와 하단 `StatusBar` 우측 버전(`vX.Y.Z`) 클릭형 수동 확인 버튼, 재시작 설치 전 미저장 파일(`dirtyPaths`) 확인 및 보조 창 정리 기능 추가 ([상세 스펙](.backlog/done/exe-installer-github-release/spec.md))

### Changed
- **릴리즈 스킬 태그 푸시 및 UI 용어집 동기화**: `release-charge-craft` 스킬 Ship 단계에 `vX.Y.Z` annotated tag 생성·푸시 및 GitHub Actions 릴리즈 확인 절차를 연동하고, `docs/ui-glossary.md`에 업데이트 배너·상태바 버전 버튼 항목을 반영 ([상세 스펙](.backlog/done/exe-installer-github-release/spec.md))

## [2.0.0] - 2026-12-05

### Added
- **VS Code 도킹 워크벤치 & Electron 보조 창(Pop-out)**: 좌측 액티비티 바·사이드바(`Explorer`, `Briefing`, `Docs & Help` TOC), 중앙 멀티탭 2패인 `PaneWorkspace`(탭 드래그 앤 드롭), 하단 통합/좌우 분할 패널(`Oscilloscope` + `Watch & MMIO`), 우측 100% `Testbed` 사이드바, 하단 상태바 및 에디터 탭·`Oscilloscope` Electron 보조 창(Pop-out) 실시간 동기화 추가 ([상세 스펙](.backlog/done/vscode-ui-layout/spec.md))
- **VS Code 스타일 중첩 폴더 트리 Explorer**: 임의 깊이 중첩 폴더 트리, 인라인 파일·폴더 CRUD 및 하위 경로/`BuildConfig`/열린 탭 일괄 동기화, 커스텀 삭제 확인 모달, 우클릭 컨텍스트 메뉴, 키보드 탐색, 드래그 앤 드롭 이동, 미저장(`●`) 및 진단 에러/경고 버블업 배지 추가 ([상세 스펙](.backlog/done/vscode-explorer-tree/spec.md))
- **Testbed 2D PCB 그래픽 보드 & GPIO 신호 흐름**: Stage 1-1 인라인 SVG PCB 보드(MCU·LED·Contactor Coil·AUX SW), HIGH 방향성 전류 흐름 및 `LOW→HIGH` 단발 펄스, `GPIO_DIR` Hi-Z 경고, `PAUSED`/`Snapshot Cursor`/배속/`HARDFAULT` 시뮬레이션 연동, 보드 `AUX SW` 클릭 및 핀/MMIO 툴팁 추가 ([상세 스펙](.backlog/done/testbed-graphics-mcu-led/spec.md))

### Changed
- **워크벤치 레이아웃 영속성 스키마 V2 전환**: `DockedWorkbenchLayout`(schemaVersion 2)로 전환하고 기존 V1 플로팅 레이아웃 세이브 파일 자동 마이그레이션 지원(코드·진행도·마일스톤 스냅샷 100% 보존), `docs/ui-glossary.md` 및 ADR-0008 최신화 ([상세 스펙](.backlog/done/vscode-ui-layout/spec.md))

### Removed
- **인앱 플로팅 창 레거시 시스템 제거**: `FloatingWindowFrame`, 3방향 드래그 스냅, 중앙 분할선, 하단 도구 런처 바 및 `Tear-off` 플로팅 보조 에디터 제거 ([상세 스펙](.backlog/done/vscode-ui-layout/spec.md))

## [1.2.0] - 2026-11-25

### Added
- **플로팅 창 3방향 드래그 스냅 & 중앙 분할선**: 모든 플로팅 창에서 좌·우·상단 드래그 모서리 스냅, 반투명 고스트 프리뷰, 드래그 언스냅(`restoreBounds` 복원) 및 좌/우 스냅 창 경계 중앙 분할선(`splitRatio` 30:70~70:30) 비율 조절·영속화 추가 ([상세 스펙](.backlog/done/floating-window-snap-layout/spec.md))
- **`Concepts & Help` 탭 및 인라인 용어 도움말**: `Docs & Reference Manual`에 Ch 1~Ch 5 순차 해금 개념 용어 탭(`현재 스테이지 핵심`/`전체` 필터, 5-섹션 카드, 4탭 통합 검색)을 신설하고, 미션 브리핑·매뉴얼 본문·진단 카드에 인라인 용어 호버 툴팁·클릭 팝오버·기술 문서 딥링크 추가 ([상세 스펙](.backlog/done/concepts-and-help-ui/spec.md))

### Changed
- **공용 플로팅 창 프레임 및 포커스 우선 런처 통일**: 6개 플로팅 창 모두 `FloatingWindowFrame`을 사용하도록 통일하고 수동 `Snap Left` 버튼을 제거했으며, 하단 도구 런처 바를 포커스 우선(Focus-first) 전환 규칙으로 개선 ([상세 스펙](.backlog/done/floating-window-snap-layout/spec.md))
- **통합 매뉴얼 명칭 개편 및 UI 용어집 동기화**: 하단 런처 `Datasheet`를 `Docs & Help`로, 창 제목을 `Docs & Reference Manual`로 변경하고 `docs/ui-glossary.md`·`GLOSSARY.md` 최신화
- **미사용 `Peek` 투명화 모드 제거**: 상단 HUD `Peek` 버튼 및 플로팅 창 투명화 상태(`peekActive`) 제거

## [1.1.0] - 2026-11-25

### Added
- **윈도우 타이틀바 앱 버전 표시**: Electron 앱 윈도우 타이틀바 및 HTML 타이틀에 현재 앱 버전을 표시하도록 추가
- **테크트리 수직 PCB 레이아웃 & 노드 인스펙터**: `TechTreeOverlay`에 수직 PCB 기반 레이아웃, 줌/팬 탐색, 노드 인스펙터 사이드 패널 추가
- **UI 용어집 및 개발 문서**: 워크벤치 UI 표준 용어 매핑 문서(`docs/ui-glossary.md`) 및 Windows Git Worktree 정션 보호 규칙(`GEMINI.md`) 추가

### Changed
- **미션 브리핑 플로팅 윈도우 전환**: `MissionBriefingPanel`을 이동/조절 가능한 플로팅 윈도우로 전환하고 가독성 및 개별 토글형 힌트 UI 개선
- **Electron 윈도우 크롬 정리**: 기본 상단 애플리케이션 메뉴 바를 제거하고 윈도우 단축키 구성
- **테스트 실행 구조 개선**: Vitest 단위 테스트(`unit`)와 네이티브 E2E 테스트(`e2e`) 프로젝트를 분리하고 타임아웃 안정화

## [1.0.0] - 2026-11-25

### Added
- **워크벤치 & 기본 빌드/에뮬레이션 (M1)**: Electron 데스크톱 워크벤치 셸, Overlay VFS 및 원자적 영속화, 네이티브 RISC-V Clang/LLD 빌드 엔진·듀얼 뷰 진단 드로어, RV32IM GPIO 샌드박스 에뮬레이터, 라이브 테스트베드, 플로팅 Datasheet 및 Stage 1-1 검증 루프 ([상세 스펙](.backlog/done/m1-vertical-slice-blinky/spec.md))
- **디버거, 오실로스코프 & Ch 1 (M2)**: 클래식 IDE 테마·로컬 폰트·윈도우 컨트롤, `.debug_line` 기반 스텝 디버거·브레이크포인트·MMIO/전역 변수 Watch, 60Hz min-max 데시메이션 플로팅 오실로스코프 및 스냅샷 커서, `UART0` 시리얼 모니터·`ADC0` 전압 프리셋, Ch 1 (`1-2`~`1-5` POST 인증) 및 비차단 회귀 배지 ([상세 스펙](.backlog/done/m2-debugger-scope-and-ch1/spec.md))
- **멀티파일 빌드 파이프라인, 인터럽트/타이머 & Ch 2 (M3)**: 멀티파일 VFS/빌드 파이프라인 및 분리형 보조 에디터, `[2. Build Pipeline]` 오버레이 및 `.i`/`.o`/`.elf` 인스펙터, `IRQ_CTRL` 선점형 디스패치 및 `crt0` C 벡터 테이블, `TIM0` 1kHz PWM·`TRGO`→`ADC0` 동기화, Ch 2 (`2-1`~`2-4`, `B1`, `ch2-cert`) 및 C & Build Guide ([상세 스펙](.backlog/done/m3-hal-build-ui-and-ch2/spec.md))
- **Makefile SSOT, 증분 빌드 & Ch 3 EVSE 프로토콜 (M4)**: `MakeSubsetRunner` 및 `mtimeSeq` 증분 빌드 엔진, Stage 4 `Makefile` SSOT 에디터(Tab 빠른 수정) 및 읽기 전용 파이프라인 인스펙터, Ch 3+ 물리 핀 Seam 및 EVSE CP/PP 준물리 테스트베드 모델, Ch 3 다이아몬드 테크트리 (`3-1`~`3-4`, `B2` SRAM 오버플로우) ([상세 스펙](.backlog/done/m4-make-ssot-and-ch3/spec.md))
- **안전 보호 완전체, Ch 4~5, 영속화 & Electron 패키징 (M5)**: `EXTI` RCD 선점 인터럽트, `WDT` 독립 워치독·`SYS->RST_SR`, 과전류/NTC `ADC0` 채널 및 `20 ms` 컨택터 지연·릴레이 융착 모델, Ch 4(`4-1`~`4-3`, `ch4-cert`) 및 Ch 5(`5-1`, `ch5-cert`) 통합 EVSE 상태 머신·2단계 Fault Latch, `Reference Manual` 전 섹션 및 에디터 심볼 호버·점프, `SaveEnvelope v2` 업캐스터·마일스톤 스냅샷 Diff/복원·`.zip` 백업, OS별 LLVM 사이드카 `extraResources` Electron 패키징 및 22-stage 골든 E2E 회귀 수트 ([상세 스펙](.backlog/done/m5-safety-master-and-release/spec.md))

### Fixed
- IPC 저장 시 `mtimeSeq` 단조 증가가 유지되도록 수정
