# 01 — 다중 파일 VFS·분할 컴파일 빌드 및 보조 에디터 Tear-off

**Spec:** [spec.md](../spec.md)

**What to build:** 플레이어가 워크스페이스에서 `.c`/`.h` 파일을 자유롭게 생성·이름변경·삭제하고, 보조 플로팅 에디터를 Tear-off하여 `.h`와 `.c`를 나란히 편집하며, `BuildEngine`과 네이티브 `clang`/`ld.lld`가 다중 `.c` 파일을 `.o`로 분할 컴파일·링킹(`-I`/`-D`/`-Wall`/`-O0`/`-O2` 플래그 및 `BuildConfiguration` 영속화 포함)할 수 있는 수직 슬라이스.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] `WorkspaceVfs` 및 폴더 트리 UI에서 플레이어가 `src/`·`include/` 하위 `.c`/`.h` 파일을 생성·이름변경·삭제할 수 있으며, 읽기 전용 시스템 오버레이 경로는 보호되고 `mtimeSeq`가 단조 증가하며 `WorkspacePersistence`에 영속 저장된다.
- [ ] 메인 에디터 탭에서 Tear-off 액션을 통해 보조 플로팅 에디터(`secondaryEditor`)를 열거나 닫고 드래그·최소화할 수 있으며, 열린 파일과 창 좌표가 `WorkbenchLayout`에 영속화된다.
- [ ] `BuildEngine` 및 `CompilerToolchain`이 설정된 다중 `.c` 소스 목록과 컴파일러 플래그(`-I`, `-D`, `-Wall`, `-O0`/`-O2`)에 따라 각 소스를 `.i`/`.o`로 분할 컴파일하고 선택된 `.o` 목록을 `ld.lld`로 링킹해 `.elf`를 생성하며, `BuildConfiguration`이 영속 저장된다.
- [ ] 다중 파일 링크 오류(`undefined reference`, `multiple definition`) 및 전처리/컴파일 오류가 구조화된 진단 카드와 원본 로그로 정상 보고된다.
- [ ] Vitest 통합 테스트에서 다중 `.c`/`.h` 생성·분할 컴파일·링킹 성공 및 `undefined reference`/`multiple definition` 실패 케이스, 보조 에디터 Tear-off 레이아웃 영속화 및 UI 동작이 검증된다.
