# MVP 소프트웨어 아키텍처 모듈 경계 및 프로젝트 저장 포맷 설계

Type: grilling
Label: wayfinder:grilling
Status: resolved
Blocked by: 07, 08, 09

## Question

[플랫폼·엔진 및 C 실행 아키텍처 결정](./03-platform-and-c-execution-architecture.md), [코어 게임플레이 루프 및 모듈 재사용·리팩토링 방식 결정](./04-core-loop-and-module-reuse-mechanics.md), [가상 MCU 레지스터 모델 및 테스트베드 시뮬레이션 규격 결정](./05-virtual-mcu-and-testbed-model.md), [C 빌드 시스템 학습 메커니즘 및 단계별 도입 설계](./06-c-build-learning-mechanics.md), [인게임 워크스페이스 UI/UX 레이아웃 프로토타입 및 확정](./07-workspace-ui-ux-prototype.md)과 커리큘럼·레퍼런스 설계([1차 완결(AC EVSE) 상세 커리큘럼 및 스테이지·테크트리 구성](./08-ac-evse-curriculum-and-tech-tree.md), [인게임 레퍼런스(데이터시트·규격서) 및 온보딩·힌트 전달 설계](./09-in-game-reference-and-onboarding.md))를 종합하여, 즉시 구현 스펙(`spec.md`)으로 전환 가능한 **Deep Module 아키텍처 경계(Seam)**와 **플레이어 프로젝트·진행도 저장 포맷**을 어떻게 확정할 것인가?

- 플로팅 멀티윈도우 워크스페이스 UI, `CompilerToolchain`·`Make Subset Runner` 샌드박스, Web Worker 기반 `Virtual MCU`·`Testbed` 시뮬레이터(읽기 전용 파형 스냅샷 링버퍼 포함), 2단계 `Verification Scenario` 채점·회귀 실행기, 커리큘럼·레퍼런스 레지스트리 사이의 모듈 인터페이스와 메시지 프로토콜은 어떻게 분리할 것인가?
- 플레이어의 단일 지속 C 워크스페이스(`include/`, `src/`, `Makefile`), 증분 빌드 캐시 메타데이터, 스테이지 해금·비차단 회귀·`Chapter Certification` 상태, 플로팅 창 레이아웃 좌표를 웹(IndexedDB/내보내기)과 Electron 데스크톱에서 어떤 스키마와 버전 마이그레이션 규칙으로 영속화할 것인가?

## Answer

1. **코어 Deep Module 구성 및 Seam · Adapter 배치**:
   - 모든 코어 모듈은 DOM·`Worker` 전역 객체에 직접 의존하지 않는 **순수 TypeScript 모듈**로 설계하여, Vitest TDD에서는 **In-Process Adapter**로 격리 검증하고 브라우저·Electron 런타임에서만 Worker·스토리지 Adapter를 주입한다.
   - **5대 핵심 Deep Module 및 Seam 구성**:
     1. **`WorkspaceVfs` & `WorkspacePersistence` Module**: 읽기 전용 시스템·규격 오버레이 계층과 플레이어 쓰기 계층(`include/`, `src/`, `Makefile`) 병합 조회·편집, 단조 논리 리비전(`mtimeSeq`) 갱신, `Chapter Certification` 마일스톤 스냅샷 비교·복원, 표준 `.zip` 가져오기/내보내기, 스키마 업캐스팅 담당. **`StorageBackend` Seam** 뒤에 ① 웹 `IndexedDB` Adapter, ② Electron 로컬 원자적 파일(`userData` IPC) Adapter, ③ 테스트용 `InMemoryStorage` Adapter를 둔다.
     2. **`BuildEngine` Module**: 빌드 1~4단계 정책 및 `Make Subset Runner`(`mtimeSeq` 기반 `Rebuilt`/`Cached` 판정), `.i`/`.o`/`.elf` 아티팩트 추출, Clang/LLD 듀얼 뷰 진단 카드(`Reference Manual` 딥링크 매핑) 생성 담당. **`CompilerToolchain` Seam** 뒤에 ① 전용 **Build Web Worker** 내 커스텀 RISC-V Clang + `ld.lld` + `llvm-ar` WASM Adapter(IndexedDB/Cache API 캐싱), ② 테스트용 픽스처/Node WASM Adapter를 둔다.
     3. **`SimulationSession` Module**: `.elf` 로드(Flash/SRAM 권한 매핑, `.debug_line`·`.symtab` 인덱싱), `10 MHz`(`CPI = 1`) Zero-GC `TypedArray` 기반 순수 TS `RV32IM` 인터프리터 + 32비트 MMIO 주변장치(`SYS`/`IRQ_CTRL`/`GPIO`/`TIM0+TRGO`/`ADC0`/`EXTI`/`WDT`/`UART0`) + 준물리 `Testbed`(`~5 µs` 에지 과도구간, `~20 ms` 컨택터 지연) + 읽기 전용 이벤트 스냅샷 링버퍼를 **단일 동기 Lockstep 루프**로 결합한다. 내부 **`McuCore` Seam**을 분리해 MVP는 순수 TS 코어(`50~150 MIPS`)로 구축하되 추후 초고배속 회귀 가속이 필요할 때 상위 인터페이스 변경 없이 Rust/C → WASM Adapter로 교체 가능하게 유지하며([ADR-0001](../../../../docs/adr/0001-rv32im-elf-emulation-for-virtual-mcu.md)), 외부 **`SimulationRuntime` Seam** 뒤에 ① 전용 **Simulation Web Worker** Adapter, ② Vitest 헤드리스 검증용 `InProcessSimulation` Adapter를 둔다.
     4. **`VerificationRunner` Module**: `BuildEngine`과 `SimulationSession` 인터페이스를 조합해 단일 스테이지 `Verify`(첫 실패 사이클·파형 즉시 정지 + 실패 진단 카드 생성), 현재 챕터 비차단 회귀 점검, `Chapter Certification` 누적 검증을 실행한다.
     5. **`CurriculumRegistry` & `WorkbenchStore` Module**: `CurriculumRegistry`는 5개 챕터(20개 메인 + 2개 보너스) 테크트리, 잠금 슬롯(`🔒`), 비파괴 추가 배포 파일, 3단계 힌트, 3대 탭 `Reference Manual` 섹션·비트필드 명세를 선언형 데이터로 제공하고, `WorkbenchStore`는 플로팅 창 좌표·스냅·탭·HUD 모드·진행 배지 등 저주파 UI 상태를 관리한다.

2. **2-Worker 격리 토폴로지 및 COOP/COEP 무의존 60Hz 스트리밍 프로토콜**:
   - **2-Worker 스레드 격리**: 메인 UI 스레드와 분리된 **① Build Worker**(Clang/LLD WASM 전용)와 **② Simulation Worker**(`SimulationSession`·`VerificationRunner` 전용)로 격리하여, 컴파일 중 파형 프레임 드롭과 플레이어 `while(1)` 무한 루프로 인한 UI 프리징을 원천 차단한다.
   - **COOP/COEP 무의존 프레임 배치(`postMessage` + `Transferable`)**: 정적 웹 호스팅·임베드 iframe·Electron 전 환경에서 `COOP`/`COEP` 보안 헤더 제약 없이 동작하도록 `SharedArrayBuffer`를 사용하지 않는다. 대신 `Simulation Worker`가 약 `16 ms`(`60 Hz`) 단위로 시뮬레이션을 진행한 뒤, **`~5 µs` 스파이크 글리치가 소실되지 않도록 구간별 Min-Max 피크 보존 데시메이션(Peak-Preserving Decimation)을 거친 파형 `TypedArray`**와 최신 `Testbed` 상태·`UART0` TX 증분 바이트를 단일 `SimulationFrameDelta` 메시지로 전송한다.
   - **이원화 렌더링·상태 동기화**: 고주파(`60 fps`) 오실로스코프 파형과 `Testbed` 보드 애니메이션은 React 리렌더링을 우회해 Canvas 2D 루프가 프레임 버퍼를 직접 구독하고, `CodeMirror 6` 실행 줄(`PC`)·인터랙티브 32비트 `MMIO` 비트필드·전역 워치 심볼·읽기 전용 스냅샷 커서는 **일시정지·브레이크포인트·`Verify` 실패 정지·커서 클릭 시점에만** React `WorkbenchStore`와 동기화한다.

3. **2단계 채점 Seam 구동 메커니즘(`-e __verify_main`) 및 Verify 시점 자동 회귀**:
   - **Ch 1 ~ Ch 2 규격 헤더(`.h`) 계약 검증**: 단일 파일 단계(`1-1`)부터 플레이어의 `src/main.c`에 `int main(void)`가 존재하므로, `Verify` 실행 시 플레이어 소스를 변형하지 않고 캐시된 플레이어 `.o`들과 스테이지별 C 검증 하네스(`verify_harness.o` + `crt0_verify.o`)를 **`ld.lld -e __verify_main` 커스텀 엔트리**로 링크한다. 이를 통해 `main` 심볼 충돌 없이 실제 Clang 헤더 타입 일치·`static`/`extern` 가시성·LLD 링킹 계약을 정통으로 검증한다.
   - **Ch 3 ~ Ch 5 물리 핀·파형 검증**: 내부 C 심볼이나 헤더에 일절 의존하지 않고 플레이어의 `Makefile`(SSOT)이 산출한 정식 `.elf`(`_start -> main`)를 그대로 구동하여 선언형 `Testbed` 물리 입출력·타이밍·2단계 `Fault Latch` 시나리오로만 채점한다.
   - **비차단 회귀 실행 시점**: 수동 `Sandbox Run` 및 일반 편집·컴파일 중에는 백그라운드 회귀를 돌리지 않고, 플레이어가 **`Verify`를 실행할 때** 현재 스테이지 판정 직후 동일 채점 Seam 범위(Ch 1, Ch 2 각각 내부 및 Ch 3~5 누적 필수 시나리오)의 기통과 시나리오들을 Simulation Worker에서 고속 점검해 비차단 회귀 배지를 갱신한다.

4. **읽기 전용 오버레이 VFS · 논리 리비전(`mtimeSeq`) 빌드 캐시 및 표준 `.zip` 휴대 포맷**:
   - **2계층 오버레이 VFS**: Freestanding 표준 헤더, `1-3` 이후 제공되는 `mcu.h`, Ch 1~2 규격 계약 헤더는 런타임에 `CurriculumRegistry`에서 **읽기 전용 오버레이**로 마운트하며(임의 수정 방지 및 패치 시 자동 반영), 플레이어가 작성·편집한 파일과 스테이지 최초 진입 시 비파괴 추가 배포(`Additive Injection`)된 스타터 파일만 쓰기 계층에 영속 저장한다.
   - **논리 리비전(`mtimeSeq`) 영속화 및 임시 바이너리 캐시**: `3-1`(`Makefile 첫 출항 & Stale .o 버그`)에서 `.h` 전제조건 누락 시 실제 Make와 동일하게 stale `.o` 버그가 재현되도록 암묵적 헤더 해시 대신 편집·빌드 시마다 단조 증가하는 **논리 수정 순번(`mtimeSeq`)**만 파일 메타데이터로 영속화한다. 수백 ms 내 재생성 가능한 바이너리(`build/*.i`, `build/*.o`, `build/*.elf`)는 세이브 및 내보내기 파일에서 제외하고 세션/IndexedDB 임시 캐시에서만 유지한다.
   - **웹 ↔ Electron 영속화 및 표준 `.zip` 내보내기/가져오기**: 자동 저장은 웹 `IndexedDB`와 Electron 로컬 원자적 파일 Adapter로 처리하고, 백업 및 웹 데모 ↔ Steam(Electron) 이관 포맷은 압축 해제 시 실제 `include/`, `src/`, `Makefile` 폴더 구조를 바로 확인할 수 있고 `.chargecraft/save.json` 메타데이터를 포함한 **표준 `.zip` 아카이브**를 지원한다.

5. **마일스톤 스냅샷 안전망 · 스키마 업캐스터 및 패치 마이그레이션 규격**:
   - **단일 활성 워크스페이스 + `Chapter Certification` 자동 스냅샷**: 다중 프로필 슬롯·수동 체크포인트 대신 단일 지속 프로젝트 몰입감을 유지하되, 각 **`Chapter Certification` 통과 시점의 플레이어 소스 스냅샷(`milestoneSnapshots`)을 읽기 전용으로 자동 보존**하여 대규모 리팩토링 중 과거 인증 시점 코드와의 비교(Diff) 및 복원을 지원한다.
   - **`SaveEnvelope` 스키마 및 비파괴 마이그레이션 규칙**:
     - `schemaVersion`(정수) 변경 시 순수 함수 체인 기반 **순차 스키마 업캐스터(`v1 -> v2 -> ...`)**를 로드 시 적용한다.
     - 게임 패치로 특정 스테이지의 검증 시나리오 리비전(`verifiedScenarioRev`)이 갱신된 경우, 기존 스테이지·챕터 해금 상태는 그대로 유지하고 해당 스테이지 배지만 비차단 **`needs_reverify`(`재검증 필요`)**로 표시한다.
     - 플로팅 창 레이아웃(`workbenchLayout`) 좌표는 모니터·해상도 변경 시 화면 밖 유실을 막기 위해 로드 및 창 리사이즈 시 현재 뷰포트 경계 안으로 **자동 클램핑(Auto-clamping)**한다.

6. **아키텍처 결정 기록(ADR)**:
   - [ADR-0006: 2-Worker Deep Module 런타임 격리 및 오버레이 VFS·논리 리비전 영속화 아키텍처 채택](../../../../docs/adr/0006-two-worker-deep-modules-and-overlay-vfs-persistence.md)
