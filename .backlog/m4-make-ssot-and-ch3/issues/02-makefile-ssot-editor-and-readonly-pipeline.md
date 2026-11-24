# 02 — Makefile SSOT 에디터 및 읽기 전용 Build Pipeline 인스펙터 전환

**Spec:** [spec.md](../spec.md)

**What to build:** Build 4단계(`3-1` 이후)에서 워크스페이스 루트 `Makefile` 편집을 해금해 빌드의 단일 진실의 원천(SSOT)으로 전환하고, `Makefile` 에디터의 `Tab` 문자 시각화 및 공백 오입력 원클릭 Quick Fix와 `[Build Pipeline]` 오버레이의 읽기 전용 인스펙터(`Rebuilt`/`Cached` 배지, `.i`/`.o`/`.elf` 검사) 전환을 end-to-end로 완성하는 수직 슬라이스.

**Blocked by:** 01-make-subset-runner-and-incremental-build

**Status:** ready-for-agent

- [ ] `3-1` 이상 스테이지 진입 시 워크스페이스에 `Makefile`이 없을 때만 기본 `Makefile`을 비파괴적으로 추가하며, Build 4단계 활성화 시 `BuildConfiguration` 대신 `Makefile`이 빌드의 SSOT로 사용되고 `WorkspacePersistence`에 영속 저장된다.
- [ ] 에디터에서 `Makefile`을 열면 `Tab` 문자가 시각적으로 구분 표시되며, `missing separator` 진단 발생 시 진단 드로어 또는 에디터에서 선행 공백을 `\t`로 교정하는 원클릭 Quick Fix를 실행할 수 있다.
- [ ] Build 4단계에서 `[Build Pipeline]` 글래스 오버레이가 양방향 플래그/대상 토글을 잠그고 `Makefile` SSOT 안내 배지와 타겟별 `Rebuilt`/`Cached` 상태, `.i`/`.o`(`T`/`U`/`t`)/`.elf` 메모리 맵을 검사하는 읽기 전용 인스펙터 뷰로 동작한다.
- [ ] `3-1` 미만(Build 1~3단계)에서는 기존 `BuildConfiguration` 편집 UI와 읽기 전용 `Makefile` 미리보기 동작이 회귀 없이 유지된다.
- [ ] Vitest 렌더러/코어 테스트에서 Build 4단계 `Makefile` SSOT 빌드, `Tab` 시각화 및 Quick Fix 적용, `[Build Pipeline]` 읽기 전용 인스펙터 및 `Rebuilt`/`Cached` 배지 표시가 검증된다.
