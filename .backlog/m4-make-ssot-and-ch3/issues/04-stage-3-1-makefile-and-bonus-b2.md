# 04 — Ch 3 다이아몬드 테크트리, 스테이지 3-1(Stale .o) 및 보너스 B2(SRAM Overflow)

**Spec:** [spec.md](../spec.md)

**What to build:** Ch 3 테크트리를 `ch2-cert → 3-1 → (b2 / 3-2 || 3-3) → ch3-cert` 다이아몬드 토폴로지로 구성하고, `3-1. Makefile 첫 출항 & Stale .o 버그` 검증 루프와 `Reference Manual` 가이드, 그리고 선택 보너스 `⭐ B2. 64KB SRAM의 한계(Linker Overflow 진단)`를 end-to-end로 완성하는 수직 슬라이스.

**Blocked by:** 02-makefile-ssot-editor-and-readonly-pipeline, 03-physical-pin-seam-and-evse-testbed-model

**Status:** ready-for-agent

- [ ] `CurriculumRegistry`가 Ch 3 노드를 `3-1` → (`b2` 선택 분기) / (`3-2` || `3-3` 병렬 해금) → `ch3-cert` 토폴로지로 제공하고, `b2`는 `ch3-cert` 선행 조건 및 누적 회귀 대상에서 제외된다.
- [ ] `3-1` 진입 시 기존 사용자 파일을 덮어쓰지 않고 `.h` 의존성 누락에 의한 stale `.o` 문제를 체험할 수 있는 비파괴 스타터 `Makefile`/소스를 제공하며, `Verify` 시 `Makefile` SSOT 빌드·증분 빌드 규칙 및 물리 핀 동작을 검증해 통과 시 `3-2`와 `3-3`을 동시 해금한다.
- [ ] `⭐ B2`에서 과대 전역/정적 배열(`> 64KB SRAM`)로 `ld.lld` RAM Overflow 링크 오류를 재현하고 구조화된 진단 카드 및 `.elf` 메모리 맵(`.text`/`.rodata`/`.data`/`.bss`)으로 원인을 파악해 최적화 후 `Verify`를 통과할 수 있다.
- [ ] `Reference Manual`에 `Makefile` SSOT 문법·`Tab` 규칙·stale `.o` 트러블슈팅 및 `64KB SRAM` 메모리 맵 분석 섹션이 추가된다.
- [ ] Vitest 테스트에서 Ch 3 다이아몬드 해금/인증 제외 규칙, `3-1` 비파괴 주입·stale `.o` 실패 및 수정 통과, `B2` SRAM Overflow 진단 및 최적화 통과가 검증된다.
