# 02 — 네이티브 Clang/LLD 빌드 & 듀얼 뷰 진단 드로어

**Spec:** [spec.md](../spec.md)

**What to build:** 고정 버전 포터블 네이티브 `clang`·`ld.lld` 사이드카 셋업 및 `BuildEngine`(Build 1단계 자동 빌드: Freestanding 표준 헤더·`crt0`·기본 링커 배치 기반 `.i` → `.o` → `RV32IM .elf` 생성, ELF 프로그램 세그먼트·Flash/SRAM 점유율·`.symtab`·`.debug_line` 파싱)을 Electron IPC와 에디터에 연결하여, 플레이어가 빌드 버튼 클릭 시 전처리 결과(`.i`)와 메모리 점유율을 확인하고 에러 발생 시 하단 듀얼 뷰 진단 드로어가 자동 펼쳐져 클릭한 `file:line`으로 에디터 커서가 이동하는 수직 슬라이스.

**Blocked by:** 01-desktop-workbench-shell-and-persistence

**Status:** ready-for-agent

- [ ] 멱등 사이드카 셋업 스크립트와 `CompilerToolchain` 탐색기(`CHARGECRAFT_LLVM_BIN` → 로컬/번들 사이드카 → 시스템 `PATH` 폴백)가 `execFile` 인자 배열 직접 호출(셸 미경유)로 `clang` 및 `ld.lld`를 실행한다.
- [ ] 읽기 전용 시스템 오버레이에 Freestanding 표준 헤더(`<stdint.h>`, `<stdbool.h>`, `<stddef.h>`, `<limits.h>`), `crt0` 스타트업, 기본 링커 배치(`Flash 0x0800_0000 256KB`, `SRAM 0x2000_0000 64KB`)가 마운트된다(`mcu.h`는 `1-1`에서 미노출).
- [ ] `BuildEngine`이 `src/main.c` 단일 파일을 자동 빌드해 `.i` 전처리 텍스트, `.o` 오브젝트, 유효한 `RV32IM .elf` 바이너리를 생성하고, ELF 파서가 로드 세그먼트·엔트리 포인트·Flash/SRAM 점유율·`.symtab`·`.debug_line`(PC ↔ `file:line`)을 정확히 추출한다.
- [ ] 문법 오류·미정의 심볼·중복 정의·링커 메모리 초과 등 실패 시 Clang/LLD 원본 로그와 구조화 진단 카드(실패 단계 배지: 전처리/컴파일/링크, 초보자 원인 해설, `file:line` 위치, `Reference Manual` 섹션 ID)를 생성한다.
- [ ] 에디터에서 빌드 실행 시 성공하면 Flash/SRAM 점유율과 `.i` 미리보기를 확인할 수 있고, 실패하면 하단 자동 에러 드로어(`Auto-Error / Diag`, `🔒 UART0` 탭 포함)가 자동으로 펼쳐지며 진단 카드 클릭 시 CodeMirror 6 에디터가 해당 파일과 줄로 점프한다.
