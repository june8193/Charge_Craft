# Virtual MCU 실행 모델로 베어메탈 RV32IM ELF 에뮬레이션 채택

Status: accepted (partially superseded by [ADR-0007](./0007-desktop-only-electron-and-native-llvm-sidecar.md) — WASM 툴체인 번들 대신 Electron 네이티브 Clang/LLD 사이드카 사용)

웹 브라우저가 WebAssembly를 기본 실행할 수 있음에도, `Charge Craft`의 플레이어 C 펌웨어는 `wasm32`로 직접 컴파일하지 않고 `CompilerToolchain` Seam 뒤의 커스텀 RISC-V 타겟 Clang/LLD/LLVM-AR WASM 번들로 베어메탈 `RV32IM` ELF를 빌드해 TypeScript 기반 RV32IM 에뮬레이터(Web Worker)에서 실행한다. 임베디드 교육 게임에서 필수적인 사이클 단위 결정론적 실행, 선점형 인터럽트, 메모리 보호 트랩, 레지스터·스텝 디버깅을 브라우저 WASM 샌드박스 직접 실행으로는 구현할 수 없기 때문이다.

## Considered Options

- **플레이어 C → WebAssembly(`wasm32`) 직접 컴파일 + 호스트 MMIO 브릿지 (기각)**:
  1. **`while(1)` 틱 동기화 불가**: 브라우저 WASM 함수 호출은 `return`할 때까지 호스트로 제어권을 반환하지 않으므로, Testbed 물리/전기 틱과 클럭을 맞추려면 Asyncify 같은 무거운 바이트코드 재작성이 필요하며 이 과정에서 디버그 정보가 손상된다.
  2. **선점형 인터럽트(ISR) 불가**: 타이머 만료나 누전 폴트 발생 시 실행 중인 메인 루프의 임의 지점을 즉시 중단하고 ISR로 점프한 뒤 복귀(`mret`)하는 선점 제어를 표준 웹 WASM 런타임이 지원하지 않는다.
  3. **메모리 보호 트랩(HardFault) 부재**: WASM Linear Memory는 단일 평탄 바이트 배열이므로 Flash 쓰기 금지나 미매핑 주소 역참조 시 MCU 수준의 주소 권한별 HardFault 트랩을 발생시키기 어렵다.
  4. **레지스터·스텝 디버깅 불가**: 실행 중 내부 레지스터나 콜스택을 호스트 JS에서 읽어올 수 없어 줄 단위 스텝 실행 및 레지스터 스냅샷 구현이 막힌다.
- **ARM Cortex-M(Thumb) ELF 에뮬레이션 (기각)**: 실무 MCU(예: NXP S32K314)와 동일한 ISA이나, 16/32비트 가변 길이 Thumb-2 명령어셋과 복잡한 NVIC 스택 프레임으로 인해 자체 에뮬레이터 구현·유지보수 비용이 과도하다. 실무 임베디드 감각은 Virtual MCU의 메모리 맵 주변장치·인터럽트 모델로 재현한다.
- **베어메탈 RISC-V(`RV32IM`) ELF + TypeScript 에뮬레이터 (채택)**: 고정 32비트 명령어로 에뮬레이터 구현이 간결하며, `step(N_cycles)` 클럭 동기화, `mtvec`/`mret` 기반 선점형 ISR, 메모리 버스 권한 트랩, `.debug_line` + `.symtab` 기반 스텝 디버깅을 모두 완전히 제어할 수 있다.

## Consequences

- npm 기본 `@yowasp/clang`(`wasm32-wasip1` 전용) 대신 `-DLLVM_TARGETS_TO_BUILD="RISCV"`로 빌드한 커스텀 Clang/LLD/LLVM-AR WASM 번들과 Freestanding sysroot를 유지보수해야 한다.
- TypeScript 에뮬레이터 코어는 단일 `Seam` 뒤에 격리하여, 향후 초고배속 시뮬레이션이 필요해질 경우 인터페이스를 바꾸지 않고 Rust/WASM 에뮬레이터 Adapter로 교체할 수 있게 유지한다.
