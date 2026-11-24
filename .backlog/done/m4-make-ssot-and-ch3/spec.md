# Spec: M4 물리 핀 Seam 승계, Make Subset Runner SSOT 및 Ch 3 완주

## Problem Statement (문제 정의)

M3에서 다중 파일 분할 컴파일·링킹 UI(`[2. Build Pipeline]`), `IRQ_CTRL`, `TIM0` 위상 동기 및 `Ch 2 Certification`이 완성되었으나, 현재 빌드는 GUI 설정(`BuildConfiguration`)과 읽기 전용 `Makefile` 미리보기에 의존하며 모든 검증은 규격 헤더 계약(`-e __verify_main`)에 묶여 있다. 이로 인해 플레이어가 직접 `Makefile`을 작성·유지보수하며 증분 빌드(`Rebuilt`/`Cached`)와 stale `.o` 버그를 다루는 Build 4단계 SSOT 경험이 불가능하고, Ch 3부터 내부 `.h`/`.c` 시그니처를 자유롭게 리팩토링하면서 IEC 61851-1 Control Pilot(CP) 및 Proximity Pilot(PP) 물리 프로토콜을 구현·검증할 수 없다.

## Solution (해결 방안)

TypeScript 기반의 결정론적 **`Make Subset Runner`**와 `Makefile` 에디터(`Tab` 시각화·Quick Fix)를 도입해 Build 4단계에서 `Makefile`을 **단일 진실의 원천(SSOT)**으로 전환하고 `[Build Pipeline]` 오버레이를 읽기 전용 인스펙터로 전환한다. 동시에 Ch 2→Ch 3 전환선에서 채점·회귀 경계를 규격 헤더 계약에서 **Virtual MCU 물리 핀·파형 입출력 Seam**(`_start -> main` 정식 ELF 실행)으로 승계하고, `Testbed`에 CP 분압/듀티/다이오드 결함/스파이크 글리치 및 Type 2 PP 코딩 저항 준물리 모델을 추가하여 **Ch 3(`3-1` ~ `3-4` + 선택 보너스 `B2`)** 완주 루프를 구현한다.

## User Stories (사용자 스토리)

1. As a player entering Ch 3 (`3-1`), I want to edit a real `Makefile` directly using variables, explicit/pattern rules (`%.o: %.c`), automatic variables (`$@`, `$<`, `$^`), and `.PHONY`, with `Tab` character visualization and one-click Quick Fix for space-indentation mistakes, so that `Makefile` becomes the single source of truth (SSOT) for building my firmware.
2. As a player in Build Stage 4, I want the `[Build Pipeline]` overlay to become a read-only inspector showing `Rebuilt` vs `Cached` status per object file based on logical modification sequence (`mtimeSeq`), alongside `.i`/`.o`(`T`/`U`/`t`)/`.elf` memory maps, so that I can observe incremental builds and diagnose stale `.o` bugs when a `.h` dependency is omitted.
3. As a player unlocking optional bonus `B2` after `3-1`, I want to trigger and diagnose a `64KB SRAM` Linker Overflow error in `ld.lld` and inspect `.text`/`.rodata`/`.data`/`.bss` occupancy in the read-only `.elf` memory map without `B2` blocking `Ch 3 Certification`, so that I understand embedded memory constraints.
4. As a player in Ch 3 onward, I want the verifier and non-blocking regression checker to grade my normal `_start -> main` ELF solely through Virtual MCU physical pins and waveforms, so that I am completely free to refactor my internal `.h`/`.c` module signatures.
5. As a player in `3-2` (unlockable in parallel with `3-3`), I want to read CP states (`A: +12V`, `B: +9V`, `C: +6V`, `E: 0V`, `F: -12V`, rejecting unsupported `+3V`), debounce deterministic spike glitches, compute IEC 61851-1 PWM duty cycles (`6A~80A`), and monitor the vehicle diode ($D_1$) `-12V` negative peak, so that my firmware enforces safe Control Pilot handshakes.
6. As a player in `3-3` (unlockable in parallel with `3-2`), I want to read Type 2 PP coding resistors (`1500 Ω → 13A`, `680 Ω → 20A`, `220 Ω → 32A`, `100 Ω → 63A`) via `ADC0`, reject open/invalid cables, and limit CP PWM current to $\min(I_{\text{EVSE\_rated}}, I_{\text{PP\_cable}})$, so that cable ampacity is never exceeded.
7. As a player in `3-4` (`ch3-cert`), I want to pass `Ch 3 Certification — CP·PP 연동 핸드셰이크` across combined normal charging (`13A~63A`, `A → B → C`) and fault scenarios (glitches, shorted $D_1$, open/invalid PP) with a single codebase, so that my EVSE protocol layer is certified ready for Ch 4.

## Implementation Decisions (구현 결정사항)

### 1. `Make Subset Runner` 및 Build 4단계 `Makefile` SSOT (`ADR-0004`)
- **지원 문법 서브셋**:
  - 변수 할당(`=`, `:=`, `+=`) 및 확장(`$(VAR)`), 주석(`#`), 줄 연속(`\`).
  - 명시적 규칙(`target: prereqs`), 패턴 규칙(`%.o: %.c`), `.PHONY` 선언.
  - 자동 변수(`$@`: 타겟, `$<`: 첫 번째 선행 조건, `$^`: 중복 제거된 전체 선행 조건 목록).
  - 레시피 선행 `Tab`(`\t`) 검사: 공백으로 들여쓴 레시피 줄 발견 시 Make 표준 `missing separator` 진단과 함께 원클릭 Quick Fix를 제공한다.
- **결정론적 증분 빌드(`mtimeSeq`) & Stale `.o` 모델**:
  - 파일시스템 벽시계 시간 대신 VFS의 단조 증가 논리 시퀀스 `mtimeSeq`를 기준으로 타겟 최신 여부를 판정한다.
  - 타겟 아티팩트(`.o` 또는 `.elf`)의 빌드 당시 기록된 입력 `mtimeSeq` 스냅샷 대비 어떤 `prereq`의 현재 `mtimeSeq`가 더 크거나 타겟이 캐시에 없으면 `Rebuilt`, 모든 `prereq`가 변경되지 않았으면 `Cached`(기존 바이트 재사용)로 판정한다.
  - 따라서 `Makefile` 규칙에 `.h` 의존성이 누락되면 해당 `.h` 수정 후에도 `.o`가 `Cached`로 남아 **stale `.o` 버그**가 결정론적으로 재현된다.
- **SSOT 전환 및 UI 연동**:
  - `3-1` 미만(Build 1~3단계)에서는 기존 `BuildConfiguration` + 읽기 전용 `Makefile` 미리보기를 유지한다.
  - `3-1` 진입 시 워크스페이스에 기본 `Makefile`을 비파괴적으로 추가(기존 `Makefile`이 없을 때만)하고, Build 4단계가 활성화되어 `Makefile`이 빌드의 SSOT가 된다.
  - `Makefile` 에디터는 `Tab` 문자 시각화(`→` 등)와 공백 들여쓰기 Quick Fix를 제공한다.
  - Build 4단계에서 `[Build Pipeline]` 오버레이는 플래그/대상 토글 편집을 잠그고 `Makefile` 파싱 그래프와 타겟별 `Rebuilt`/`Cached` 배지, `.i`/`.o`(`T`/`U`/`t`)/`.elf` 메모리 맵을 보여주는 **읽기 전용 인스펙터 뷰**로 전환된다.

### 2. Ch 2→Ch 3 채점 Seam 승계 (`ADR-0002`, `ADR-0006`)
- **물리 핀·파형 Seam 실행 모델**:
  - Ch 3(`3-1`~`3-4`, `B2`) 검증은 `crt0_verify.s` 및 `verify_contract_*.h` 하네스를 링크하지 않고, 플레이어 `Makefile`이 빌드한 정식 `_start -> main` `.elf`를 그대로 `SimulationSession`에 로드해 실행한다.
  - 단, `3-1`의 `Makefile` 규칙·증분 빌드 검증 및 `B2`의 `64KB SRAM` Linker Overflow 검증은 빌드/메모리 맵/증분 상태 검사를 포함해 수행한다.
- **시나리오 타임라인 주입 및 관찰**:
  - 물리 핀 검증기(`VerificationRunner` 확장)는 가상 시간(`10 MHz` 사이클) 단위로 결정론적 시나리오 스텝을 실행하며, Testbed 입력(CP 전압/EV 상태, PP 저항 전압, 글리치/다이오드 결함)을 주입하고 지정된 윈도우 내 `TIM0` CP PWM 출력(주파수 `1 kHz` 허용 오차, 듀티비 `%`, DC 모드) 및 `GPIO` 핀 상태를 관찰해 합격/실패 및 실패 지점 파형 스냅샷·진단 카드를 반환한다.
  - 비차단 회귀 추적 역시 Ch 3+ 스테이지에 대해 동일한 물리 핀 Seam으로 동작한다.

### 3. EVSE 물리 신호 프로토콜 & `Testbed` 준물리 모델 (`ADR-0003`)
- **Control Pilot (CP) 분압 및 PWM 듀티 규격**:
  - EVSE 내부 `1 kΩ` ($R_1$) 및 차량 측 저항 분압에 의해 결정되는 CP 양전압 레벨:
    - `State A` (미연결): `+12 V` (`12000 mV`)
    - `State B` (차량 연결, S2 개방): `+9 V` (`9000 mV`)
    - `State C` (충전 요청, S2 닫힘): `+6 V` (`6000 mV`)
    - `State E` (단락/오류): `0 V` (`0 mV`)
    - `State F` (EVSE 폴트): `-12 V` (`-12000 mV`)
    - 비규격 `+3 V` (`3000 mV`, State D 제외 규칙) 인가 시 충전 불허로 방어한다.
  - **IEC 61851-1 PWM 듀티 공식 (`1 kHz`, ±12V)**:
    - $10\% \le D \le 85\% \implies I_{\max} = D \times 0.6$ (`6 A ~ 51 A`)
    - $85\% < D \le 96\% \implies I_{\max} = (D - 64) \times 2.5$ (`51 A ~ 80 A`)
  - **결함 주입 모델 (순수 결정론적)**:
    - **차량 다이오드($D_1$) 단락**: CP PWM 음의 반주기가 `-12 V`로 내려가지 않고 양의 분압 전압과 동일한 양전압(또는 비정상 단락 레벨)으로 유지되도록 모델링한다.
    - **스파이크 글리치(Spike Glitch)**: 지정된 사이클 구간 동안 CP 아날로그 전압에 단발/단기 이상 전압 펄스를 주입한다(랜덤 없음).
- **Proximity Pilot (PP) Type 2 코딩 저항 테이블**:
  - `1500 Ω` → `13 A`, `680 Ω` → `20 A`, `220 Ω` → `32 A`, `100 Ω` → `63 A`에 대응하는 결정론적 분압 `mV` 값을 `ADC0_CH_PP`로 공급하며, `Open`(미연결/단선) 및 `Invalid`(비규격 중간 저항) 상태를 지원한다.
  - 최종 허용 전류는 $\min(I_{\text{EVSE\_rated}}, I_{\text{PP\_cable}})$ 규칙을 따른다.
- **Testbed UI 확장**:
  - 플레이어가 샌드박스 실행 중 EV 상태(`A`/`B`/`C`/`E`), PP 케이블 정격(`13A`/`20A`/`32A`/`63A`/`Open`/`Invalid`), 결함 토글(다이오드 $D_1$ 단락, CP 스파이크 글리치)을 제어하고 현재 CP 상태·목표 듀티·PP 전류를 시각적으로 확인할 수 있는 Testbed 패널을 제공한다.

### 4. Ch 3 커리큘럼 토폴로지 & `Reference Manual` (`ADR-0002`, `ADR-0004`)
- **다이아몬드 테크트리**:
  - `ch2-cert` → `3-1` → (`b2` 선택 분기) / (`3-2` || `3-3` 병렬) → `3-4` (`ch3-cert`) → `4-1`.
  - `b2`는 `3-1` 클리어 시 해금되며 `ch3-cert`의 선행 조건 및 누적 회귀 대상에서 제외된다.
- **스테이지 요약**:
  - `3-1. Makefile 첫 출항 & Stale .o 버그`: 비파괴 `Makefile` 템플릿/예제 제공, 패턴 규칙·자동 변수 작성 및 `.h` 의존성 누락으로 인한 stale `.o` 재현·해결.
  - `⭐ B2. 64KB SRAM의 한계 (Linker Overflow 진단)`: 대용량 정적/전역 배열로 `64KB SRAM` 초과 시 `ld.lld` 링크 에러와 `.elf` 메모리 맵 진단 후 최적화 통과.
  - `3-2. Control Pilot 프로토콜`: State A/B/C/E/F 판별, 글리치 디바운싱, 듀티 공식(`6A~80A`), $D_1$ 다이오드 `-12V` 감시.
  - `3-3. Proximity Pilot 케이블 용량 감지`: Type 2 저항 테이블 판독 및 $\min(I_{\text{EVSE\_rated}}, I_{\text{PP\_cable}})$ 전류 제한, 단선/비규격 차단.
  - `3-4. Ch 3 Certification — CP·PP 연동 핸드셰이크`: `13A~63A` 케이블 + EV `A→B→C` + 글리치/다이오드 불량/비규격 PP 복합 시나리오 동시 통과.
- **`Reference Manual` Ch 3**: `Makefile` SSOT & 증분 빌드/stale `.o` 가이드, `.elf` SRAM 오버플로 가이드, IEC 61851-1 CP 분압·듀티·다이오드 규격, Type 2 PP 코딩 저항 테이블을 추가한다.

## Testing Decisions (테스트 결정사항)

- 검증 기준: Vitest 격리 환경에서 실제 네이티브 `clang`/`ld.lld`와 결정론적 `RV32IM` 시뮬레이터를 사용하여 공개 인터페이스 및 외부 관찰 동작을 Red-Green-Refactor TDD로 검증한다.
- **사전 합의된 테스트 심 (Pre-agreed Seams — `/ticket-runner`가 추가 질의 없이 직접 사용)**:
  1. **`MakeSubsetRunner` + `BuildEngine` + `CompilerToolchain` SSOT 증분 빌드 심** *(실제 네이티브 `clang`/`ld.lld` + `WorkspaceVfs`)*
     - Catches: `Makefile` 변수(`=`/`:=`/`+=`/`$(VAR)`)/패턴 규칙(`%.o: %.c`)/자동 변수(`$@`/`$<`/`$^`)/`.PHONY` 파싱 오류, `Tab` 누락(`missing separator`) 진단 및 Quick Fix 결함, `mtimeSeq` 기반 `Rebuilt`/`Cached` 판정 및 `.h` 의존성 누락 시 stale `.o` 미재현, `64KB SRAM` Linker Overflow 진단 누락.
     - Misses: CodeMirror 6 `Tab` 문자 데코레이션 픽셀 렌더링 및 Electron IPC 직렬화.
  2. **`SimulationSession` + `VerificationRunner` 물리 핀·파형 Seam 및 EVSE 준물리 심** *(정식 `_start -> main` ELF + `PeripheralBus`)*
     - Catches: Ch 3 물리 핀 Seam(`crt0_verify` 미사용) 실행 및 `TIM0` PWM 주파수/듀티/`GPIO` 타임라인 판정 오류, CP 분압(A/B/C/E/F/`+3V`)·$D_1$ 다이오드 단락·스파이크 글리치 모델 결함, Type 2 PP 저항 테이블(`1500/680/220/100 Ω`) 및 $\min(I_{\text{EVSE}}, I_{\text{PP}})$ 제한 오류, `3-1`~`3-4` + `B2` 골든/오답 C 펌웨어 판정 및 Ch 3 비차단 회귀 오류.
     - Misses: Testbed SVG/Canvas 시각 애니메이션 및 React 상태 바인딩.
  3. **`CurriculumRegistry` + `WorkspacePersistence` Ch 3 다이아몬드 테크트리 & 비파괴 주입 심** *(`InMemoryStorage`)*
     - Catches: `3-1` → (`b2` / `3-2` || `3-3`) → `ch3-cert` 병렬 해금 및 `B2` 인증 제외 규칙 위반, `3-1` 진입 시 기존 사용자 파일 덮어쓰기, `Makefile` 및 `BuildConfiguration` 영속화/SSOT 전환 상태 불일치.
     - Misses: 실제 로컬 파일시스템 I/O 및 창 레이아웃 드래그.
  4. **Workbench UI 통합 심** *(렌더러 `WorkbenchShell` + `BuildPipelineOverlay` + `TestbedStage`)*
     - Catches: `Makefile` 에디터 `Tab` 시각화·Quick Fix 버튼 동작 누락, Build 4단계에서 `[Build Pipeline]` 오버레이의 읽기 전용 인스펙터 전환 및 `Rebuilt`/`Cached` 배지 미표시, Testbed EV/PP/결함 주입 컨트롤 및 오실로스코프 연동 누락.
     - Misses: OS별 미세 폰트/스크롤바 렌더링 및 GPU 프레임 타이밍.
- 참고할 기존 테스트 패턴(Prior art): `tests/core/`(`BuildEngine.test.ts`, `VerificationRunner.test.ts`, `CurriculumRegistry.test.ts`, `Tim0TrgoAdc0Settling.test.ts`), `tests/renderer/`(`BuildPipelineOverlay.test.tsx`, `VerifyWorkflow.test.tsx`, `SandboxTestbed.test.tsx`).

## Out of Scope (범위 제외 사항)

- `EXTI` · `WDT` · 컨택터 `~20 ms` 개폐 지연 · 릴레이 융착 · RCD 누전 차단 · 2단계 `Fault Latch` 및 Ch 4~5 스테이지 (M5)
- `Chapter Certification` 자동 마일스톤 스냅샷 Diff·복원 UI, `schemaVersion` 업캐스터, `.zip` 백업 및 Steam 배포용 Electron 패키징 (M5)
- 실제 GNU Make 바이너리 호출 및 링커 스크립트(`.ld`) 직접 편집 (MVP 영구 제외)

## Further Notes (기타 참고사항)

- **결정론 및 비파괴 원칙**: CP 스파이크 글리치 및 $D_1$ 다이오드 단락은 `Math.random()` 없이 사이클 경과량과 시나리오 파라미터만으로 결정론적으로 동작한다. `3-1` 및 `B2` 진입 시 주입되는 `Makefile` 또는 예제 파일은 동일 경로의 플레이어 파일이 없을 때만 추가한다.
