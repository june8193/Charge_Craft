# Spec: M5 안전 보호 완전체, Ch 4~5 완주, 영속화 & Steam(Electron) 패키징

## Problem Statement (문제 정의)

M4에서 `Make Subset Runner` SSOT 전환과 Ch 3(`3-1`~`3-4`, `B2`) 물리 핀 Seam이 구축되었으나, 현재 Virtual MCU에는 감전·화재 방지 핵심 주변장치(`EXTI`, `WDT`), 기계식 컨택터 개폐 지연(`~20 ms`) 및 릴레이 융착(`Aux` 고착), 과전류·과온도 센서가 구현되어 있지 않다. 또한 Ch 4~5 커리큘럼과 2단계 `Fault Latch` 검증 시나리오가 비어 있고, `Reference Manual` 에디터 심볼 호버·점프, `Chapter Certification` 마일스톤 스냅샷 Diff·복원, `schemaVersion` 업캐스터, `.zip` 백업, 그리고 OS별 최소 LLVM 사이드카 Electron 패키징 및 전체 22개 스테이지 골든 회귀 수트가 미완성 상태다.

## Solution (해결 방안)

Virtual MCU에 `EXTI`(RCD 누전 고우선순위 즉시 선점), `WDT`(키 레지스터 킥 및 타임아웃 하드웨어 리셋·`GPIO` 0 페일세이프·`SYS->RST_SR` 원인 판별), 과전류/NTC `ADC0` 채널, 그리고 컨택터 `~20 ms` 기계식 지연·`Aux` 융착 모델을 추가해 안전 보호 하드웨어와 `Testbed` 결함 주입을 완성한다. 이를 기반으로 **Ch 4(`4-1`~`4-3` 병렬 → `ch4-cert`)** 및 **Ch 5(`5-1` 통합 상태 머신 → `ch5-cert`)**를 2단계 `Fault Latch` 규칙과 누적 스트레스 테스트로 개통하고, `Reference Manual` 전 섹션 및 에디터 심볼 호버·점프, 마일스톤 스냅샷 Diff·복원·순차 업캐스터·`.zip` 백업, OS별 최소 사이드카 Electron 패키징과 전체 22개 스테이지 골든 회귀 수트로 MVP를 완결한다.

## User Stories (사용자 스토리)

1. As a player in Ch 4 (`4-1`, parallel with `4-2` and `4-3`), I want my firmware to react within `100 ms` (`t_ACoff1`) despite the `~20 ms` mechanical contactor opening delay and detect a welded contactor when `Aux` remains closed after coil-off, latching permanent `State F`, so that I master fail-safe mechanical switching.
2. As a player in `4-2` (parallel with `4-1` and `4-3`), I want a high-priority `EXTI` interrupt (`ISR_EXTI`) to preempt the main loop on RCD trip (`AC 30 mA / DC 6 mA`) and cut off the contactor immediately into permanent `State F`, alongside `ADC0` overcurrent and NTC over-temperature protection, so that critical electrical/thermal faults are handled deterministically.
3. As a player in `4-3` (parallel with `4-1` and `4-2`), I want to kick `WDT` (`KR`) periodically and observe hardware reset returning all `GPIO` outputs to `0` on firmware hang, then inspect `SYS->RST_SR` on reboot to distinguish watchdog reset from power-on reset, so that my EVSE recovers safely from software deadlocks.
4. As a player in `ch4-cert` (`4-4`), I want to pass all cumulative Ch 3 normal/protocol scenarios and Ch 4 safety stress scenarios (`100 ms` trip, welded relay, RCD, overcurrent, over-temperature, watchdog hang) with a single firmware codebase, so that my safety layer is certified before Ch 5.
5. As a player in Ch 5 (`5-1` → `ch5-cert` / `5-2`), I want to integrate the complete `State A ↔ B ↔ C ↔ E ↔ F` EVSE state machine enforcing the two-tier `Fault Latch` rule (cable-unplug recoverable vs permanent `-12V` `State F` until hardware power reset) and pass the Final Certification stress suite, so that I complete all 20+2 stages.
6. As a player reading and editing firmware, I want all `Reference Manual` sections unlocked across Ch 4~5 and hovering/clicking an MMIO register or spec symbol in the code editor to jump straight to its datasheet section, so that I can diagnose hardware behavior without leaving the workbench.
7. As a player maintaining a single persistent firmware project, I want automatic read-only `Chapter Certification` milestone snapshots with Diff/restore UI, seamless `schemaVersion` save upcasting with non-blocking `needs_reverify` patch badges, and portable `.zip` backup export/import, so that I can refactor boldly without losing certified progress.
8. As a desktop player receiving the release build, I want the Electron app bundled with minimal OS-specific `clang`/`ld.lld` sidecar binaries via `extraResources` and verified against all 22 golden firmware stages, so that the offline game works reliably out of the box.

## Implementation Decisions (구현 결정사항)

### 1. 안전 주변장치(`EXTI`, `WDT`, `SYS->RST_SR`, 센서) & 준물리 컨택터 모델 (`ADR-0003`)
- **`EXTI` (외부 인터럽트, `0x4000_6000`)**:
  - 레지스터: `CR`(상승/하강 에지 및 활성화), `SR`(W1C 펜딩 플래그), `IER`(인터럽트 활성화).
  - `IRQ_CTRL` 슬롯 `IRQ_NUM_EXTI = 2` 및 `crt0` 약한 심볼 `ISR_EXTI`를 추가한다. RCD 트립 발생 시 고우선순위 설정에 따라 메인 루프 및 저우선순위 ISR을 즉시 선점한다.
- **`WDT` (독립 워치독, `0x4000_7000`) & `SYS->RST_SR`**:
  - 레지스터: `KR`(키 레지스터: 활성화/리로드 키), `PR`/`RLR`(타임아웃 사이클 설정), `SR`(동작 상태).
  - 타임아웃 만료 시 즉시 MCU 하드웨어 리셋을 수행하며 모든 `GPIO` 출력(`DIR`/`OUT`)을 `0`으로 복귀(컨택터 자동 개방)하고 `SYS->RST_SR`의 워치독 리셋 비트를 세트한다(전원 리셋 비트와 구분, W1C 클리어).
- **과전류·NTC 과온도 `ADC0` 채널**:
  - `ADC0_CH_CURRENT = 2`(정류 실효 전류 비례 정수 mV/mA 스케일), `ADC0_CH_TEMP = 3`(NTC 온도 분압 정수 mV 스케일)을 추가한다.
- **컨택터 `~20 ms` 기계식 지연 & `Aux` 융착 모델**:
  - `GPIO` 컨택터 코일 상태 변경 후 실제 주 접점 및 `Aux` 피드백 접점이 목표 상태에 도달하기까지 `~20 ms`(`200_000 cycles` at `10 MHz`) 결정론적 지연을 적용한다.
  - `Aux` 릴레이 융착 결함 주입 시 코일 `OFF` 명령 이후에도 `Aux` 접점이 닫힘(`1`) 상태로 고착된다.
- **`Testbed` UI**: 샌드박스 결함 주입 패널에 RCD 트립, 릴레이 융착, 과전류, 과온도 토글/프리셋을 추가한다.

### 2. Ch 4~5 커리큘럼 토폴로지 & 2단계 `Fault Latch` 검증 (`ADR-0002`, `ADR-0003`)
- **다이아몬드 테크트리 완결 (총 20 메인 + 2 보너스 = 22 스테이지)**:
  - `ch3-cert` → (`4-1` || `4-2` || `4-3` 병렬) → `ch4-cert` (`4-4`) → `5-1` → `ch5-cert` (`5-2`).
- **2단계 `Fault Latch` 상태 전이 규칙**:
  ```
  [1단계: 차량/케이블 일시 오류] (D1 단락, 비규격 PP, +3V 등)
    └─ 즉시 충전 차단 → State A(+12V 대기) 복귀 시 에러 해제 및 재충전 허용

  [2단계: 치명적 안전 결함] (릴레이 융착, RCD 트립, 과전류 등)
    └─ 즉시 코일 OFF + CP -12V(State F) 고정(Fault Latch)
    └─ 케이블 분리/재연결(A→B→C) 시도에도 재충전 절대 불허
    └─ 오직 MCU 하드웨어 전원 리셋으로만 래치 해제
  ```
- **누적 `Chapter Certification` 범위**:
  - `ch4-cert` 및 `ch5-cert`는 Ch 3부터 누적된 모든 필수 물리 핀 시나리오와 해당 챕터의 신규 안전·통합 스트레스 시나리오를 단일 ELF(`_start -> main`)로 동시 통과해야 한다(`B1`, `B2` 제외).

### 3. `Reference Manual` 완결 & 에디터 심볼 호버·점프 (`ADR-0005`)
- `Reference Manual` 3대 탭에 `EXTI`, `WDT`, `SYS->RST_SR`, 과전류/NTC `ADC0` 채널, 컨택터 `~20 ms` 지연 및 `100 ms` 차단 데드라인, 2단계 `Fault Latch` 규격 섹션과 비트필드 명세를 추가해 전체 목차를 100% 집필한다.
- 코드 에디터에서 MMIO 레지스터 토큰(`GPIO->BSRR`, `TIM0->CR`, `EXTI->SR`, `WDT->KR`, `SYS->RST_SR` 등) 또는 주요 규격 심볼을 호버/클릭하면 해당 `Reference Manual` 섹션으로 즉시 이동하는 딥링크 인터랙션을 제공한다.

### 4. 영속화 완전체: 스냅샷 Diff·복원, 업캐스터 & `.zip` 백업 (`ADR-0006`)
- **`SaveEnvelopeV2` 및 순차 업캐스터**:
  ```
  SaveEnvelopeV2 {
    schemaVersion: 2
    playerFiles: PlayerFileRecord[]
    stageProgress: Record<string, StageProgressEntry & { verifiedScenarioRev?: number }>
    milestoneSnapshots: Record<string, { certId: string; capturedAt: string; files: PlayerFileRecord[] }>
    workbenchLayout: WorkbenchLayout
    buildConfig?: BuildConfiguration
  }
  ```
  - 로드 시 `v1 -> v2` 순수 업캐스터 체인을 실행하고, 스테이지의 현재 `scenarioRev`가 저장된 `verifiedScenarioRev`보다 높으면 기존 해금/클리어 이력을 유지한 채 상태만 `needs_reverify`로 표시한다.
- **마일스톤 스냅샷 Diff·복원**: `Chapter Certification`(`ch1-cert`~`ch5-cert`) 통과 시 플레이어 소스(`include/`, `src/`, `Makefile`) 읽기 전용 스냅샷을 자동 저장하고, UI에서 현재 코드와의 라인 Diff 확인 및 선택적 복원을 지원한다.
- **표준 `.zip` 내보내기/가져오기**: 압축 해제 시 `include/`, `src/`, `Makefile` 폴더 구조가 그대로 드러나며 `.chargecraft/save.json` 메타데이터를 포함하는 `.zip` 아카이브를 생성·파싱한다.

### 5. Electron 사이드카 패키징 & 22스테이지 골든 회귀 수트 (`ADR-0007`)
- Windows/Linux용 최소 `clang`·`ld.lld`(및 런타임 필수 공유 라이브러리)만 `extraResources`로 번들링하는 빌드·패키징 파이프라인을 검증하고, 패키지 모드 리소스 경로 해석을 보장한다.
- `1-1`~`ch5-cert` + `B1` + `B2` 전체 22개 스테이지에 대한 결정론적 골든 C 펌웨어 회귀 수트를 구축해 단일 실행으로 전 스테이지 통과를 검증한다.

## Testing Decisions (테스트 결정사항)

- 검증 기준: Vitest 격리 환경에서 실제 네이티브 `clang`/`ld.lld`와 결정론적 `RV32IM` 시뮬레이터를 사용하여 공개 인터페이스 및 외부 관찰 동작을 Red-Green-Refactor TDD로 검증한다.
- **사전 합의된 테스트 심 (Pre-agreed Seams — `/ticket-runner`가 추가 질의 없이 직접 사용)**:
  1. **`SimulationSession` + `PeripheralBus` 안전 주변장치 & 준물리 동역학 심** *(정식 `_start -> main` ELF + `MemoryMap`)*
     - Catches: `EXTI` RCD 트립 고우선순위 선점(`ISR_EXTI`) 및 W1C 플래그 누락, `WDT` `KR` 킥/타임아웃 하드웨어 리셋 시 `GPIO` 0 복귀 및 `SYS->RST_SR` 리셋 원인 판별 오류, 컨택터 `~20 ms` 기계식 지연 및 `Aux` 융착 고착 모델 결함, 과전류/NTC `ADC0` 채널 스케일 오류.
     - Misses: Testbed UI SVG 애니메이션 및 React 상태 바인딩.
  2. **`PhysicalPinVerifier` + `CurriculumRegistry` Ch 4~5 시나리오·테크트리 & 2단계 폴트 래치 심** *(정식 ELF + `InMemoryStorage`)*
     - Catches: `4-1`~`4-3` 병렬 다이아몬드 해금 및 `ch4-cert` → `5-1` → `ch5-cert` 진행 오류, 1단계(케이블 분리 복구) vs 2단계(영구 `State F` `-12V` 래치, 재연결 불허 및 하드웨어 리셋 해제) 판정 오류, Ch 3~5 누적 `Chapter Certification` 스트레스 테스트 및 전체 22개 스테이지 골든 펌웨어 회귀 실패.
     - Misses: 에디터 호버 UI 포지셔닝 및 Electron IPC 창 제어.
  3. **`WorkspacePersistence` 스냅샷·업캐스터·`.zip` 휴대 포맷 심** *(`InMemoryStorage` + `WorkspaceVfs`)*
     - Catches: `SaveEnvelope` `v1 -> v2` 순차 업캐스터 누락, `verifiedScenarioRev` 변경 시 `needs_reverify` 비차단 마이그레이션 오류, `Chapter Certification` 마일스톤 스냅샷 저장/Diff/복원 데이터 손실, `.zip` 아카이브 내보내기/가져오기 시 `include/`/`src/`/`Makefile`/`.chargecraft/save.json` 왕복 무결성 결함.
     - Misses: 실제 OS 파일 다이얼로그 및 로컬 파일시스템 원자적 rename.
  4. **Workbench UI & Electron 패키징 심** *(렌더러 `WorkbenchShell`/`CodeMirrorEditor`/`TestbedStage` + `CompilerToolchain`)*
     - Catches: 에디터 심볼 호버·클릭 → `Reference Manual` 딥링크 점프 누락, 스냅샷 Diff·복원 UI 및 `.zip` 백업 내보내기/가져오기 버튼 동작 오류, Testbed RCD/융착/과전류/과온도 결함 주입 컨트롤 누락, `extraResources` 사이드카 경로 해석 및 `electron:dist` 패키징 구성 결함.
     - Misses: OS별 네이티브 설치 프로그램 서명 및 실제 Steam 클라이언트 런타임 실행.
- 참고할 기존 테스트 패턴(Prior art): `tests/core/`(`IrqCtrlAndInterrupts.test.ts`, `Ch3CertificationAndRegression.test.ts`, `WorkspacePersistence.test.ts`), `tests/main/`(`CompilerToolchain.test.ts`), `tests/renderer/`(`EvseTestbedControls.test.tsx`, `DatasheetAndBriefing.test.tsx`).

## Out of Scope (범위 제외 사항)

- DC 급속 충전 및 상위 통신 프로토콜 (CAN, PLC, ISO 15118, OCPP 서버 백엔드)
- 도전과제, 리더보드, 클라우드 동기화, 다국어 현지화, 오디오 폴리싱 등 출시 후 상용 부가 요소
- 다중 프로필 세이브 슬롯 및 수동 체크포인트 관리 (자동 `Chapter Certification` 스냅샷 및 `.zip` 백업으로 대체)

## Further Notes (기타 참고사항)

- **결정론 및 비파괴 원칙**: 모든 안전 결함(RCD, 릴레이 융착, 과전류, 과온도, 워치독 행) 및 컨택터 `~20 ms` 지연은 난수 없이 사이클 수와 시나리오 입력만으로 결정론적으로 동작한다.
- **최종 릴리즈 게이트**: M5 완료 시 `npm run typecheck`, `npm test`, `npm run electron:dist`가 모두 에러 없이 통과해야 한다.
