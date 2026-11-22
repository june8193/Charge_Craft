# 샌드박스 C 컴파일·링킹·실행 기술 리서치

Type: research
Label: wayfinder:research
Status: resolved
Blocked by: none

## Question

웹 브라우저(WASM) 및 데스크톱(웹 래퍼 또는 게임 엔진) 환경에서 플레이어가 작성한 다중 파일 C 코드(`.c`/`.h`, 빌드 설정)를 실제로 전처리·컴파일·링킹하고 가상 MCU 시뮬레이터와 결정론적으로 연동해 안전하게 실행·디버깅할 수 있는 실용적 기술 선택지와 각각의 트레이드오프는 무엇인가?

세부 조사 항목:
1. **샌드박스 C 컴파일러/링커 후보 비교**: Clang/LLVM WASM(`wasm-clang`/WASI SDK), TinyCC(`tcc` WASM/내장), 경량 C 컴파일러(`chibicc` 등)의 번들 크기, 컴파일·링킹 속도, C99/C11 지원 범위, 전처리기(`#include`/헤더 가드) 및 링커(중복 심볼/`extern`/`static`/`.a`) 에러 메시지 품질, 오프라인 구동 가능 여부.
2. **실행 및 가상 MCU 연동 방식 비교**:
   - (A) 플레이어 C 코드를 WASM 모듈로 컴파일하여 호스트와 MMIO 함수/공유 메모리로 통신하는 방식
   - (B) RISC-V 또는 ARM Cortex-M ELF로 크로스 컴파일 후 경량 에뮬레이터 위에서 실행하는 방식
   - `while(1)` 메인 루프의 틱 단위 제어, 인터럽트 서비스 루틴(ISR) 진입/복귀, 무한 루프·잘못된 포인터 역참조 격리, 변수/레지스터 상태 디버깅 용이성 비교.
3. **플랫폼 프레임워크 결합성 비교**: 웹 기술 스택(React/Svelte + Canvas/WebGL + Monaco/CodeMirror + Tauri/Electron Steam 배포) vs 게임 엔진(Godot/Unity + 코드 에디터 구현 및 C 툴체인 연동)의 개발 생산성과 웹/Steam 동시 대응 난이도.

## Answer

상세 비교 보고서: [01-c-toolchain-sandbox-research-report.md](../assets/01-c-toolchain-sandbox-research-report.md)

### 핵심 비교 요약 및 의사결정 시사점

1. **C 컴파일러/링커**:
   - **Clang/LLVM WASM (`@yowasp/clang`, 압축 ~23–27MB)**은 C99/C11, 전처리기(`#include`/헤더 가드), `lld` 링커 에러 메시지 품질에서 임베디드 C 교육에 가장 적합하다. Steam 데스크톱에서는 동일 WASM 또는 네이티브 `clang`/`wasi-sdk` 사이드카로 오프라인 고속 컴파일이 가능하다.
   - `tcc`/`chibicc`/`c4`는 경량·고속이나 C11/전처리기/링커 진단 품질이 떨어져 빌드 학습 게임의 핵심 피드백이 약화된다.
2. **가상 MCU 실행 방식**:
   - **방식 A (C → WASM 모듈 + 호스트 연동)**는 `while(1)` 사이클 제어, 선점형 ISR, HardFault 메모리 보호 트랩, 스텝/변수 워치 디버깅이 브라우저 WASM 구조상 매우 어렵다.
   - **방식 B (C → RISC-V `RV32IM` ELF + 경량 에뮬레이터)**는 완전 결정론적 클럭 동기화, ISR(`mtvec`/`mret`) 구현, 메모리 맵 권한 트랩, DWARF 기반 스텝·워치 디버깅이 모두 가능해 임베디드 교육 게임에 압도적으로 유리하다.
3. **플랫폼 프레임워크**:
   - **웹 기술 스택(React/Svelte + CodeMirror 6 + Canvas/WebGL) + Electron/Tauri** 조합이 멀티파일 에디터, 오실로스코프 UI, C 툴체인 통합, 웹/Steam 단일 코드베이스 대응에서 게임 엔진(Godot/Unity) 대비 마찰도가 훨씬 낮다.
