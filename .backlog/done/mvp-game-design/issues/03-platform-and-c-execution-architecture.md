# 플랫폼·엔진 및 C 실행 아키텍처 결정

Type: grilling
Label: wayfinder:grilling
Status: resolved
Blocked by: 01

## Question

[샌드박스 C 컴파일·링킹·실행 기술 리서치](./01-c-toolchain-sandbox-research.md) 결과를 바탕으로, `Charge Craft` MVP의 타겟 배포 우선순위(웹 브라우저 + Steam 데스크톱 병행 여부), 애플리케이션/게임 프레임워크, 그리고 플레이어 C 코드의 컴파일·링킹·실행 샌드박스 아키텍처(WASM 타겟 컴파일 + MMIO 브릿지 vs 가상 ISA 크로스 컴파일 + 에뮬레이터 등)를 무엇으로 확정할 것인가?

## Answer

1. **타겟 플랫폼 우선순위 및 데스크톱 패키징 전략**:
   - **웹 브라우저 우선 개발 + Electron 기반 데스크톱 앱 패키징을 MVP에 포함**한다.
   - 웹 빌드로 무설치 접근성과 빠른 플레이테스트를 확보하고, 동일 웹 코드베이스를 Electron으로 패키징해 OS별 Chromium/WASM 렌더링 일관성과 `steamworks.js` 연동 기반을 함께 확보한다.
2. **애플리케이션 UI · 에디터 · Testbed 렌더링 스택**:
   - **React + TypeScript + CodeMirror 6 + Canvas 2D/SVG** 조합을 채택한다.
   - 도킹·플로팅 윈도우 생태계를 활용하고, 경량 CodeMirror 6(~300KB)로 브레이크포인트·레지스터 인라인 위젯 확장을, Canvas 2D/SVG로 60fps 파형 및 Testbed 보드 렌더링을 구현한다.
3. **Virtual MCU 실행 아키텍처**:
   - **베어메탈 RISC-V(`RV32IM`) ELF 크로스 컴파일 + TypeScript 자체 에뮬레이터(Web Worker)**를 채택한다.
   - S32K314 등 실무 ARM Cortex-M MCU의 개발 감각(메모리 맵 레지스터, 타이머/ADC, 인터럽트, HardFault)은 ISA 자체가 아니라 후속 티켓에서 설계할 Virtual MCU 주변장치 모델로 재현한다.
   - **MVP 디버깅 범위**: 경량 DWARF(`.debug_line`) + ELF 심볼 테이블(`.symtab`) 수준으로 소스 줄 단위 브레이크포인트·스텝 실행, HardFault/타임아웃 발생 시 파일:줄 표시, 전역/정적 변수 및 MMIO 레지스터 워치를 지원한다(복잡한 스택 지역변수 DWARF 표현식 파서는 MVP 이후).
4. **샌드박스 `CompilerToolchain` Seam & Adapter 구성 및 C 런타임**:
   - **`CompilerToolchain` Seam 단일 WASM Adapter**: 커스텀 RISC-V 타겟(`-DLLVM_TARGETS_TO_BUILD="RISCV"`) Clang + `ld.lld` + `llvm-ar` WASM 번들을 IndexedDB/Cache API로 캐싱해 웹과 Electron 데스크톱 양쪽에서 동일한 컴파일·링킹·진단 결과를 보장한다.
   - **C 런타임·표준 헤더**: 엄격한 **Freestanding C** 환경(`<stdint.h>`, `<stdbool.h>`, `<stddef.h>`, `<limits.h>` + 최소 `crt0`/`memcpy`/`memset`만 제공, `malloc`/OS 시스콜 없음)으로 제한한다.
5. **아키텍처 결정 기록(ADR)**:
   - [ADR-0001: Virtual MCU 실행 모델로 베어메탈 RV32IM ELF 에뮬레이션 채택](../../../../docs/adr/0001-rv32im-elf-emulation-for-virtual-mcu.md)
