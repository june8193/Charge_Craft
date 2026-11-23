# 무설치 웹 배포 제외 및 Electron 데스크톱 단독 타겟·네이티브 Clang/LLD 사이드카 채택

Status: accepted (partially supersedes [ADR-0001](./0001-rv32im-elf-emulation-for-virtual-mcu.md), [ADR-0006](./0006-two-worker-deep-modules-and-overlay-vfs-persistence.md))

무설치 웹 브라우저 단독 실행 요구사항을 MVP 범위에서 제외하고 **Electron 데스크톱 애플리케이션(Steam 배포 타겟)**을 단일 런타임 플랫폼으로 확정한다. 이에 따라 [ADR-0001](./0001-rv32im-elf-emulation-for-virtual-mcu.md)의 커스텀 RISC-V Clang/LLD WASM 번들과 [ADR-0006](./0006-two-worker-deep-modules-and-overlay-vfs-persistence.md)의 `Build Worker`·웹 `IndexedDB` 영속화 계층을 제거하고, Electron 메인 프로세스(및 Vitest 테스트 환경)에서 **공식 네이티브 `clang`·`ld.lld` 사이드카 바이너리**와 **로컬 파일시스템 원자적 저장(`LocalFsStorage`)**을 직접 사용한다. 단, 내장 UI 스택(React + TypeScript + CodeMirror 6 + Canvas 2D), 베어메탈 `RV32IM` ELF 크로스 컴파일 + 순수 TS 에뮬레이터, 오버레이 VFS(`mtimeSeq`)·`-e __verify_main` 채점·TS `Make Subset Runner` 등 핵심 아키텍처는 그대로 유지한다.

## Considered Options

- **정적 웹 브라우저 + Electron 병행 및 커스텀 RISC-V Clang WASM 번들 유지 (기각)**: 무설치 웹 데모가 불필요한 상태에서 커스텀 LLVM WASM 크로스 빌드·캐싱·WASI VFS 마운트 및 웹 `IndexedDB` 이중 스토리지 유지보수 비용만 증가시킨다.
- **플레이어 C 코드를 호스트 OS 네이티브 실행 파일(`.exe`/`.dll`)로 직접 컴파일·실행 (기각)**: 데스크톱 전용 앱이더라도 호스트 네이티브 실행으로는 잘못된 포인터 역참조(`HardFault`)·무한 루프 샌드박싱, `10 MHz` Lockstep 가상 시간, 선점형 ISR, 한 줄 스텝 디버깅을 구현할 수 없으므로 베어메탈 `RV32IM` ELF 에뮬레이션([ADR-0001](./0001-rv32im-elf-emulation-for-virtual-mcu.md))은 유지한다.
- **Electron 데스크톱 단독 타겟 + 네이티브 Clang/LLD 사이드카 + 단일 Simulation Worker (채택)**: 공식 배포판 LLVM 바이너리(`--target=riscv32-unknown-elf -march=rv32im -mabi=ilp32 -ffreestanding -nostdlib`)를 그대로 동봉해 WASM 툴체인 빌드 부담을 제거하고 컴파일 속도를 수십 ms 수준으로 단축하며, Vitest 테스트와 실제 게임 런타임이 동일한 `CompilerToolchain` 어댑터를 공유한다.

## Consequences

- `CompilerToolchain` Seam 뒤에는 Electron 메인 프로세스(IPC 경유)와 Vitest가 공통으로 사용하는 네이티브 프로세스 어댑터(`execFile` 인자 배열 직접 호출, 셸 미경유로 명령어 인젝션 차단)를 두며, 배포 패키징 시 OS별 최소 `clang`·`ld.lld` 바이너리와 Freestanding 런타임(`crt0`, 표준 헤더, 기본 링커 스크립트)을 `extraResources`로 번들링한다.
- 렌더러 스레드 격리는 `Build Worker`가 제거된 **`Simulation Worker` 단일 워커** 구조로 단순화되며(60Hz 피크 보존 데시메이션 `Transferable` 프레임 배치 프로토콜은 그대로 유지), `StorageBackend` Seam은 Electron 로컬 원자적 파일 어댑터(`LocalFsStorage`)와 Vitest용 `InMemoryStorage` 2종으로 축소된다.
