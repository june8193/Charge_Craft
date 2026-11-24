# 01 — Make Subset Runner 및 증분 빌드(Rebuilt/Cached) 엔진

**Spec:** [spec.md](../spec.md)

**What to build:** TypeScript 기반의 결정론적 `Make Subset Runner`를 구현하고 `BuildEngine`·`CompilerToolchain`과 통합하여, `Makefile` 문법(변수, 명시적/패턴 규칙, 자동 변수, `.PHONY`), `Tab` 누락 진단(`missing separator`), 및 VFS `mtimeSeq` 기반 `.o`/`.elf` 증분 빌드(`Rebuilt`/`Cached` 판정과 `.h` 의존성 누락 시 stale `.o` 재현)가 실제 네이티브 `clang`/`ld.lld`로 end-to-end 동작하는 수직 슬라이스.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] `MakeSubsetRunner`가 변수(`=`, `:=`, `+=`, `$(VAR)`), 명시적 규칙(`target: prereqs`), 패턴 규칙(`%.o: %.c`), 자동 변수(`$@`, `$<`, `$^`), `.PHONY`, 주석(`#`), 줄 연속(`\`)을 파싱하고 의존성 그래프와 레시피를 해석한다.
- [ ] 레시피 줄이 `Tab`(`\t`)이 아닌 공백으로 시작할 때 Make 표준 `missing separator` 오류를 파일·줄 번호 및 Quick Fix 적용 가능한 구조화된 진단으로 보고한다.
- [ ] VFS의 `mtimeSeq`와 타겟별 입력 스냅샷을 비교해 각 `.o` 및 `.elf` 타겟을 `Rebuilt` 또는 `Cached`로 판정하며, `Cached` `.o`는 재컴파일 없이 캐시된 바이트를 재사용하고 `.h` 의존성이 누락되면 헤더 수정 후에도 `.o`가 `Cached`로 남아 stale `.o` 동작을 결정론적으로 재현한다.
- [ ] `BuildEngine`이 `Makefile` 기반 빌드 모드에서 `MakeSubsetRunner`와 네이티브 `clang`/`ld.lld`를 실행해 `.i`/`.o`(`T`/`U`/`t` 심볼)/`.elf`(Flash·SRAM 맵) 및 타겟별 `Rebuilt`/`Cached` 상태를 반환한다.
- [ ] Vitest 통합 테스트에서 `Makefile` 규칙 파싱, `Tab` 누락 진단, `mtimeSeq` 기반 `Rebuilt`/`Cached` 전환, `.h` 의존성 누락 시 stale `.o` 재현 및 `.h` 추가 후 정상 재빌드가 실제 `clang`/`ld.lld`로 검증된다.
