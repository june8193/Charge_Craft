# Charge Craft 기술 스택 아키텍처 비교 조사 보고서

`Charge Craft`(웹 브라우저 및 Steam 데스크톱 환경에서 동작하는 임베디드 C · EVSE 교육용 게임)의 핵심 기술 축인 **(1) 샌드박스 C 컴파일러/링커**, **(2) 가상 MCU 실행/연동 방식**, **(3) 플랫폼 프레임워크 결합성**에 대한 오픈소스 프로젝트 및 기술 동향 비교 보고서입니다.

---

## 1. 샌드박스 C 컴파일러 / 링커 후보 비교

### 주요 오픈소스 프로젝트 현황

1. **Clang / LLVM WASM 계열**
   - **`@yowasp/clang` (YoWASP 프로젝트, `yozef/clang-wasm`의 계승·발전 형태)**: LLVM/Clang + `wasm-ld` + `wasi-libc` sysroot를 `wasm32-wasip1` 타겟으로 패키징한 npm/PyPI 패키지. Web Worker와 인메모리 VFS 위에서 실행되며, WASI 환경의 `fork`/`exec` 부재를 JS 드라이버(`clang -###` 파싱)로 순차 실행하여 우회합니다.
   - **`binji/wasm-clang`**: Ben Smith가 공개한 브라우저 내 Clang+LLD 실행 데모/선구 프로젝트. 스트리밍 컴파일 및 Gzip/Brotli 압축 전송으로 초기 로딩을 완화하나, 최신 유지보수는 `@yowasp/clang`이나 Wasmer 패키지가 더 활발합니다.
   - **Wasmer Clang (`wasmer run clang/clang`)**: Wasmer JS SDK(WASIX/WASI)를 통해 브라우저에서 실행 가능한 Clang 패키지.
   - **`wasi-sdk` (공식 WASI C/C++ 툴체인)**: 네이티브 OS 바이너리(Windows/macOS/Linux)로 제공되는 Clang + `wasm-ld` + `wasi-libc`. 브라우저 직접 실행은 불가하지만, **Steam 데스크톱 빌드(Electron/Tauri 등)에 오프라인 사이드카로 내장**하기 적합합니다.

2. **TinyCC (`tcc`) 계열**
   - **업스트림 `tinycc` + WASM 포트 (`tcc.wasm`)**: 네이티브 x86 기준 ~100 KB의 초소형 단일 패스(single-pass) 컴파일러. Emscripten 또는 Zig로 컴파일러 자체를 `.wasm`으로 포팅할 수 있으나, **업스트림 TCC는 `wasm32` 백엔드를 기본 지원하지 않습니다**(x86, x86-64, ARM, RISC-V 네이티브 기계어/ELF 출력).
   - **`Blosc/minicc`**: TinyCC를 경량화하고 **`wasm32` 출력 백엔드를 직접 통합**한 포크로, 브라우저/인프로세스 JIT용 C→WASM 컴파일에 특화되어 있습니다.

3. **경량 교육용 C 컴파일러 계열 (`chibicc`, `8cc`, `c4`)**
   - **`chibicc` (Rui Ueyama)**: `8cc`(아카이브됨)의 후속작으로, C11의 상당 부분을 지원하며 SQLite·Git 및 자기 자신(self-hosting)을 컴파일할 수 있는 가독성 높은 컴파일러입니다. 단, **x86-64 등 네이티브 어셈블리 텍스트만 출력**하며 자체 어셈블러/링커가 없어 외부 `as`/`ld`에 의존합니다.
   - **`c4` (Robert Swierczek)**: 4개 함수(~500줄)로 작성된 교육용 바이트코드 컴파일러 + VM 인터프리터.

### 비교 축별 상세 평가

| 비교 축 | Clang/LLVM WASM (`@yowasp/clang`, Wasmer) | `wasi-sdk` (Steam 네이티브 내장) | TinyCC (`tcc` / `Blosc/minicc`) | 경량 컴파일러 (`chibicc`, `c4`, `8cc`) |
| :--- | :--- | :--- | :--- | :--- |
| **번들 크기 (비압축 / 압축)** | `@yowasp/clang`: 비압축 ~102 MB / gzip 압축 **~23–27 MB**<br>Wasmer Clang: ~100 MB / 압축 **~30 MB** | 압축 tarball **120–190 MB**, 압축 해제 시 **400–600 MB+** | 네이티브 코어 **~100 KB**; WASM 포트+표준라이브러리 포함 시 **수백 KB ~ 수 MB 초반** | 소스/바이너리 수십~수백 KB (단, `chibicc`는 외부 어셈블러·링커 필요) |
| **컴파일·링킹 속도** | 수백 ms ~ 수 초 (WASM 실행 오버헤드 존재, Web Worker 필수) | 네이티브 속도 (수십~수백 ms, 매우 빠름) | **극도로 빠름** (단일 패스 컴파일러, 수~수십 ms 수준) | 빠름 (`c4`는 즉시 바이트코드 실행) |
| **C99 / C11 지원 범위** | **완전 지원** (C99/C11/C17/C23, `<stdint.h>`, `<stdatomic.h>`, 비트필드, `volatile` 등) | **완전 지원** | C89 완전 지원, **C99 대부분 지원** (VLA, 지정 초기화 등). **C11은 부분적** (일부 `_Generic`/원자적 연산 등 미흡) | `chibicc`: **C11 대부분 지원**<br>`c4`: 극소수 부분집합 (`char`, `int`, 포인터만 지원, `struct`/부동소수점 미지원) |
| **전처리기 (`#include`/헤더 가드) 품질** | 표준 Clang 전처리기 완벽 지원, 정확한 매크로 확장 위치 추적 | 표준 Clang 전처리기 완벽 지원 | 내장 전처리기 지원 (`#include`, `#ifndef` 헤더 가드 가능). 일부 복잡한 GNU 확장/매크로 엣지케이스 약함 | `chibicc`: 자체 매크로 전처리기 지원 (trigraph/digraph 제외)<br>`c4`: **전처리기 사실상 없음** (매크로 확장/`#ifdef` 불가) |
| **링커 (중복 심볼/`extern`/`static`/`.a`) & 에러 메시지 품질** | `wasm-ld` / `lld` 사용. **교육용으로 최상급** (컬러/캐럿 진단, 정확한 파일:줄:컬럼, 타입 불일치 힌트, 중복 심볼/`undefined symbol` 명확) | `lld` 사용. **최상급** | **단일 패스 링커**로 `.a` 라이브러리 순서 의존성 존재 (`main.c lib.a` 순서 필수). `undefined symbol`, CRT 불일치 등 에러 메시지가 **단순/불친절**함 | `chibicc`: **링커 없음** (외부 `ld` 필요)<br>`c4`: **링커 없음** (단일 파일 VM 심볼 테이블만 존재) |
| **완전 오프라인 (Steam 로컬) 구동 가능 여부** | **가능** (로컬 번들링 또는 Cache API/IndexedDB 캐싱) | **가능** (Steam 로컬 설치 패키지에 직접 포함) | **가능** | **가능** (`chibicc`는 어셈블러·링커 추가 번들링 시 가능) |

> **소결**: 임베디드 C 교육 게임에서는 **`volatile`, `<stdint.h>`, 비트필드, 다중 파일 분할 컴파일(`extern`/`static`/헤더 가드), 친절한 컴파일·링커 에러 메시지**가 학습 경험의 핵심입니다. `c4`/`8cc`는 실무적 C 교육에 부적합하고, `tcc`는 링커 에러 품질과 C11 제약이 아쉽습니다. 따라서 **웹은 `@yowasp/clang` (또는 RISC-V/ARM 타겟 Clang WASM), Steam 데스크톱은 동일 툴체인 또는 네이티브 `wasi-sdk`/`clang` 사이드카**를 사용하는 것이 가장 견고합니다.

---

## 2. 실행 및 가상 MCU 연동 방식 비교

### 방식 A: 플레이어 C 코드 → WASM 모듈 컴파일 + 호스트(JS/Rust) MMIO 통신
- **구조**: 플레이어 코드를 `wasm32`로 컴파일해 인스턴스화하고, GPIO/ADC/PWM/CAN/Pilot 신호 레지스터 접근을 WASM `import` 함수(또는 `SharedArrayBuffer` / Linear Memory 특정 오프셋 폴링)로 호스트 물리/전기 시뮬레이터와 연결.
- **무한 루프(`while(1)`) 제어 메커니즘**:
  - **Asyncify (Binaryen 변환)**: 컴파일/링크 후 WASM 바이트코드를 재작성하여 호출 스택을 힙에 저장·복원하고 호스트로 제어권을 양보(yield). 단, **코드 크기/실행 오버헤드가 크고 DWARF 디버깅 정보가 심각하게 왜곡**됩니다.
  - **JSPI (JavaScript Promise Integration)**: 브라우저 VM 레벨 스택 스위칭으로 `while(1)` 내 비동기 I/O 경계에서 일시 정지 가능. Asyncify보다 깔끔하나 최신 브라우저/런타임 지원 의존성이 있습니다.
  - **Wasmtime Fuel / Epoch Interruption (Rust/Tauri 등 네이티브 호스트)**: 명령어(basic block) 단위 연료(fuel) 소진 시 트랩으로 중단 가능. 단, 브라우저 내 `WebAssembly` API에는 표준 fuel 인터럽트가 없어 Web Worker + `worker.terminate()`(강제 종료만 가능, 재개 불가) 또는 바이트코드 계측(instrumentation)이 필요합니다.

### 방식 B: RISC-V (RV32I/RV32IM) 또는 ARM Cortex-M ELF 크로스 컴파일 + 경량 에뮬레이터
- **주요 오픈소스 프로젝트**:
  - **RISC-V 경량 인터프리터**:
    - **`cnlohr/mini-rv32ima`**: 약 400줄의 헤더 온리 순수 C RV32IMA 에뮬레이터. Emscripten/WASM 컴파일이 매우 쉽고, `uvm32`(동적 할당 없는 초경량 임베디드 VM) 같은 파생 프로젝트도 존재.
    - **`d0iasm/rvemu`**: Rust로 작성된 RV32I/RV64I(+M,A,F,D) 에뮬레이터. `wasm32-unknown-unknown`으로 깔끔하게 컴파일되어 브라우저에서 직접 실행 가능.
    - **자체 RV32I/RV32IM 인터프리터**: Rust 또는 TypeScript/WASM으로 500~1,000줄 규모로 구현 가능하며 게임 틱 루프와 1:1 결합이 가장 용이.
  - **ARM Cortex-M / 범용 CPU 에뮬레이터**:
    - **Unicorn Engine (`@alexaltea/unicorn-js`, `petabyt/unicorn-wasm`)**: QEMU TCG 기반 JIT CPU 에뮬레이터. ARM Cortex-M(Thumb) 및 `uc_mmio_map`을 통한 주변장치 모킹 지원. 단, JIT 블록 캐싱 특성상 정확한 중간 명령어 사이클 단위 인터럽트 동기화가 까다로움.
    - **Qiling Framework**: Unicorn 위에 OS/시스코를 얹은 Python 프레임워크. 브라우저/웹 어셈블리 환경과는 맞지 않음.
    - **`qemu-wasm`**: QEMU TCG IR을 WASM 모듈로 동적 변환해 브라우저에서 STM32 등 풀 시스템을 구동하나, 번들/아키텍처가 무겁고 학습용 미세 제어에는 과함.

### 비교 축별 상세 평가

| 비교 축 | 방식 A: C → WASM 모듈 + 호스트 연동 | 방식 B: C → RISC-V/ARM ELF + 경량 에뮬레이터 (예: RV32IM 인터프리터) |
| :--- | :--- | :--- |
| **`while(1)` 메인 루프의 결정론적 틱/사이클 제어** | **어려움/부자연스러움.** 브라우저 WASM은 비결정론적 실행이 기본이며, `while(1)`을 1틱씩 끊어 실행하려면 Asyncify 변환이나 컴파일러 계측이 필요. 정밀한 "N 클럭 사이클 실행 후 물리 엔진 1스텝" 구현이 까다로움. | **매우 우수 (완전 결정론적).** `step(N_cycles)` 함수 호출만으로 정확히 N개 명령어/사이클만 실행 후 일시 정지 가능. 전기 회로/PWM/ADC 시뮬레이션과 클럭 동기화(lockstep)가 완벽함. |
| **인터럽트 서비스 루틴(ISR) 진입/복귀 구현 난이도** | **매우 높음.** 실행 중인 WASM 함수를 임의 지점에서 선점(preempt)해 ISR로 점프하고 컨텍스트를 복구하는 것이 표준 웹 WASM에서는 불가능에 가까움 (협력적 폴링이나 스레드/신호 우회 필요). | **쉬움~보통.** RISC-V(`mtvec`, `mepc`, `mcause`, `mret`) 또는 Cortex-M NVIC 예외 프레임을 인터프리터 루프 상단(`if (irq_pending) ...`)에서 몇 줄로 정확히 구현 가능. |
| **무한 루프·잘못된 포인터 역참조 격리 (샌드박싱)** | WASM Linear Memory가 호스트 프로세스로부터는 격리되지만, **모듈 내부의 널 포인터/스택 오버플로우가 다른 전역 데이터를 덮어쓰는 현상**을 임베디드 MCU 메모리 맵(Flash RO, SRAM RW, MMIO 영역) 규칙대로 세밀하게 트랩(HardFault/BusFault) 내기 어렵고, 무한 루프 시 워커 강제 종료 외 복구가 어려움. | **완벽한 MCU 수준 격리.** 에뮬레이터 메모리 버스 핸들러에서 주소 범위별 권한(Flash 쓰기 금지, 미매핑 주소 접근 시 즉시 BusFault 트랩, 스택 포인터 가드)을 완벽히 제어 가능. 무한 루프도 틱 예산(budget) 소진으로 안전하게 중단·관찰 가능. |
| **변수·메모리·레지스터 상태 디버깅 (스텝 실행, 워치)** | **매우 어려움.** 브라우저 WASM은 실행 중 레지스터/콜스택/로컬 변수를 호스트 JS에서 프로그래밍 방식으로 덤프할 수 없음. DWARF 파싱도 Asyncify 적용 시 깨지기 쉬움. | **매우 용이.** 모든 범용 레지스터(`x0`–`x31`), PC, CSR, 전체 RAM을 호스트가 직접 읽고 스냅샷/되감기 가능. ELF 내 DWARF 디버그 심볼(`.debug_info`, `.debug_line`)을 파싱해 **소스 라인 단위 브레이크포인트, 스텝 인/오버, 변수 워치**를 게임 UI에 직접 구현 가능. |

> **소결**: 임베디드 시스템 교육 게임의 본질(인터럽트, 타이머, 메모리 맵, HardFault 학습, 1클럭 스텝 디버깅)을 고려하면 **방식 B(특히 WASM으로 컴파일된 경량 RISC-V `RV32IM` 인터프리터 — 예: `mini-rv32ima`/`rvemu` 계열 또는 자체 Rust→WASM RV32IM 코어)**가 방식 A 대비 압도적인 제어력과 디버깅 경험을 제공합니다. (Clang/LLVM은 기본적으로 RISC-V 백엔드도 지원하므로, LLVM 기반 컴파일러를 사용하면 ELF 생성도 가능합니다.)

---

## 3. 플랫폼 프레임워크 결합성 비교

### 후보 1: 웹 기술 스택 (React/Svelte + Canvas/WebGL + Monaco/CodeMirror 6 + Tauri/Electron)
- **에디터 생태계**:
  - **Monaco Editor**: VS Code 코어, 강력한 멀티파일/IntelliSense/에러 스퀴글 제공. 단, 번들 크기 ~5–10 MB+로 무거운 편.
  - **CodeMirror 6**: 코어 **~300 KB**의 경량·모듈형 아키텍처, 불변 상태 모델로 커스텀 멀티파일 탭·인라인 위젯·디버거 브레이크포인트 UI 확장에 최적화.
- **데스크톱(Steam) 패키징**:
  - **Electron**: Chromium + Node.js 번들(기본 앱 크기 ~80–150 MB+, 유휴 RAM ~150–300 MB+). **장점**: 모든 PC에서 WebGL/오디오/WASM이 100% 동일하게 동작하며, `steamworks.js` 등 Node.js 기반 Steamworks 네이티브 연동이 성숙함.
  - **Tauri**: OS 네이티브 WebView 사용(기본 앱 크기 ~10–30 MB, RAM ~30–50 MB). **장점**: Rust 백엔드에서 경량 C 에뮬레이터/네이티브 `clang` 사이드카/Steamworks(`steamworks-rs`)를 초고속·안전하게 구동. **단점**: Linux(WebKitGTK)나 구형 macOS WebView에서 WebGL/Canvas/COOP·COEP 동작 차이가 발생할 수 있음.

### 후보 2: 게임 엔진 (Godot / Unity)
- **Godot**:
  - **`CodeEdit` 노드**: 구문 강조, 줄 번호, 코드 폴딩, 자동완성 훅 내장. 단, LSP(언어 서버)·멀티파일 프로젝트 트리·다중 도킹/플로팅 패널·고성능 오실로스코프 파형 UI를 IDE 수준으로 다듬는 데는 웹(DOM+CSS+Canvas) 대비 UI 개발 공수가 큼.
  - **웹 익스포트 제약**: 멀티스레딩(WASM Pthreads/`SharedArrayBuffer`) 사용 시 웹 호스트에 `COOP`/`COEP` 헤더가 필수이며, 브라우저 파일 시스템(IDBFS) 제약 존재.
  - **Steam 연동**: **GodotSteam** (GDExtension/모듈)으로 데스크톱 Steamworks 완벽 지원. 단, 웹 익스포트 빌드에서는 동작 불가.
- **Unity**:
  - **UI 구현**: **UI Toolkit (UXML/USS)** 또는 uGUI + TextMeshPro 사용. 코드 에디터용 문법 강조, 다중 커서, IME(한글/다국어 입력), 스크롤/가상화, 도킹 윈도우를 게임 엔진 내부에서 직접 구현·유지보수하는 마찰도가 매우 높음.
  - **웹 익스포트 제약**: WebGL(IL2CPP) 빌드에서 C# `System.Threading` 제한, 네이티브 `.dll`/`.so` 플러그인 사용 불가(`.jslib`/`.wasm` 브릿지 필요).
  - **Steam 연동**: `Steamworks.NET` / `Facepunch.Steamworks`는 데스크톱 전용이며 WebGL 빌드 시 컴파일/링크 분리가 필수.

### 비교 축별 상세 평가

| 비교 축 | 웹 스택 (React/Svelte + CodeMirror6/Monaco + Canvas/WebGL + Electron/Tauri) | 게임 엔진 (Godot / Unity) |
| :--- | :--- | :--- |
| **코드 에디터·다중 파일 트리·오실로스코프·플로팅 윈도우 UI 생산성** | **최상.** DOM/CSS Flex·Grid, CodeMirror 6/Monaco, GoldenLayout/Dockview, Canvas 2D/WebGL 오실로스코프 차트 등 검증된 IDE/대시보드 라이브러리 즉시 활용 가능. IME·복사/붙여넣기·접근성 완벽. | **낮음~보통.** Godot `CodeEdit`이 기본 제공되나 멀티파일 IDE·플로팅 윈도우·정밀 파형 뷰어를 고품질로 만들려면 상당한 자체 UI 프레임워크 작업 필요. Unity는 텍스트 에디터 구현 마찰이 특히 큼. |
| **웹 / Steam 동시 대응 난이도** | **낮음 (단일 코드베이스).** 웹 빌드를 그대로 Electron 또는 Tauri로 래핑해 Steam 출시 가능. (Electron은 렌더링 일관성 최상, Tauri는 경량/Rust 백엔드 강점) | **보통~높음.** Steam(데스크톱)은 수월하나, WebGL 익스포트 시 스레딩(`SharedArrayBuffer` COOP/COEP), 파일 I/O, 네이티브 플러그인/Steamworks 분기 처리 등 제약이 많음. |
| **C 툴체인과의 통합 마찰도** | **매우 낮음.** `@yowasp/clang`(Web Worker) 및 WASM 에뮬레이터가 JS/TS 환경과 네이티브하게 결합. 데스크톱(Electron Node / Tauri Rust)에서는 필요 시 네이티브 `clang` 사이드카로 즉시 교체·가속 가능. | **높음.** 웹 빌드에서는 엔진 WASM ↔ 컴파일러 WASM 간 `jslib`/`JavaScriptBridge` 직렬화 브릿지가 필요하고, 데스크톱에서는 GDExtension/네이티브 DLL을 플랫폼별(Win/Mac/Linux)로 별도 빌드·관리해야 함. |

---

## 4. 각 축별 핵심 트레이드오프 요약

1. **C 컴파일러/링커 축 — [표준 준수·에러 품질 vs 번들 크기·속도]**
   - **Clang/LLVM (`@yowasp/clang` / `wasi-sdk`)**: ~23–27 MB(압축)의 웹 초기 다운로드 비용과 수 초대의 컴파일 시간이 들지만, **완벽한 C99/C11, 전처리기, `lld` 기반의 교육용 친화적 에러 메시지**를 제공합니다.
   - **TinyCC / 경량 컴파일러 (`tcc`, `chibicc`, `c4`)**: 수백 KB로 초경량·초고속이지만, **C11/전처리기/링커 에러 품질 결여**로 인해 임베디드 C 학습자가 문법·링킹 오류 원인을 파악하기 어렵습니다.
   - *권장*: 웹에서는 `@yowasp/clang`(Cache API/IndexedDB 캐싱), Steam에서는 동일 WASM 또는 네이티브 `clang`/`lld` 사이드카 사용.

2. **가상 MCU 실행 축 — [호스트 결합 편의성 vs 결정론적 하드웨어 제어·디버깅]**
   - **WASM 모듈 실행 (방식 A)**: 브라우저 내장 런타임을 그대로 쓰지만, **`while(1)` 사이클 제어, 선점형 ISR, HardFault 트랩, 스텝/변수 워치 디버깅이 구조적으로 매우 어렵습니다.**
   - **RISC-V(`RV32IM`) 경량 에뮬레이터 (방식 B)**: ELF 로더·DWARF 파서·에뮬레이터 코어(예: `mini-rv32ima`/`rvemu` 또는 자체 Rust→WASM RV32IM)를 유지보수해야 하지만, **완전 결정론적 클럭 동기화, 정확한 ISR 진입/복귀, 메모리 보호 트랩, 완벽한 스텝/워치 디버깅**을 구현할 수 있습니다.
   - *권장*: 방식 B (Clang으로 `riscv32-unknown-elf` ELF 생성 + WASM 컴파일된 경량 RV32IM 인터프리터).

3. **플랫폼 프레임워크 축 — [IDE/툴링 UI 생산성 vs 게임 엔진 3D/물리 연출]**
   - **웹 스택 + Electron/Tauri**: **코드 에디터·다중 파일 트리·오실로스코프·C 툴체인 통합·웹/Steam 단일 코드베이스** 측면에서 압도적으로 생산적입니다. (단, 웹과 동일한 WebGL/오디오 일관성과 쉬운 `steamworks.js` 연동을 원하면 **Electron**, 경량 패키지와 Rust 백엔드 성능을 원하면 **Tauri** 선택).
   - **게임 엔진 (Godot/Unity)**: 화려한 3D 씬 연출에는 유리하나, **멀티파일 코드 에디터 UI 구축 비용이 높고 WebGL 익스포트 시 스레딩·C 툴체인 연동 마찰이 큽니다.**
   - *권장*: `Charge Craft`처럼 코드 편집기·파형 분석기·가상 MCU 디버거가 화면의 중심인 교육용 게임에서는 **웹 기술 스택(React/Svelte + CodeMirror 6 + Canvas/WebGL) + Electron 또는 Tauri** 조합이 가장 낮은 마찰도와 높은 개발 생산성을 제공합니다.
