# 02 — [2. Build Pipeline] 글래스 오버레이 및 .i/.o/.elf 인스펙터

**Spec:** [spec.md](../spec.md)

**What to build:** 상단 HUD의 `[2. Build Pipeline]` 모드 전환(`2-2` 이전 잠금 `🔒` 노출, 이후 해금) 및 글래스 오버레이를 구현하여, 플레이어가 `.c` → `.o` 컴파일 대상과 플래그(`-I`/`-D`/`-Wall`/`-O2`)·링크 대상을 조작하고 읽기 전용 자동 생성 `Makefile` 미리보기와 `.i`(전처리)/`.o`(심볼 테이블 `T`/`U`/`t`)/`.elf`(Flash·SRAM 섹션 메모리 맵) 아티팩트 인스펙터를 실시간 검사할 수 있는 수직 슬라이스.

**Blocked by:** 01-multi-file-build-and-tear-off-editor

**Status:** ready-for-agent

- [ ] `ElfParser`가 `.o` 오브젝트 파일의 심볼 테이블(`T` 전역 정의, `U` 미정의 참조, `t` 정적 심볼)과 `.elf`의 `.text`/`.rodata`/`.data`/`.bss` 섹션 크기 및 Flash/SRAM 점유량을 파싱해 반환한다.
- [ ] `BuildEngine`이 빌드 결과에 각 파일별 `.i` 전처리 텍스트, `.o` 심볼 목록, `.elf` 메모리 맵 요약 및 현재 `BuildConfiguration`으로부터 결정론적으로 생성된 **읽기 전용 `Makefile` 미리보기** 문자열을 포함한다.
- [ ] 상단 HUD에 `[Lab & Code]` ↔ `[Build Pipeline]` 모드 전환 버튼이 표시되며, `2-2` 이전에는 잠금(`🔒`) 상태로 안내되고 `2-2` 진입 시 해금된다.
- [ ] `[2. Build Pipeline]` 글래스 오버레이에서 `.c` 컴파일 대상, `-I`/`-D`/`-Wall` 플래그, 링크 대상을 토글하면 `BuildConfiguration`과 읽기 전용 `Makefile` 미리보기가 즉시 갱신되며, `.i`/`.o`/`.elf` 노드 클릭 시 해당 아티팩트 인스펙터 패널이 열린다.
- [ ] Vitest 테스트에서 `.o` 심볼(`T`/`U`/`t`)·`.elf` 메모리 맵 파싱, 읽기 전용 `Makefile` 미리보기 생성, 그리고 렌더러 `BuildPipelineOverlay`의 플래그 토글 및 인스펙터 동작이 검증된다.
