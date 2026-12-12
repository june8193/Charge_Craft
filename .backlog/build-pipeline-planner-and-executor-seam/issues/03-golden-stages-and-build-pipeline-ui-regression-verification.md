# 03 — 전 24개 스테이지 골든 빌드·검증 및 Build Pipeline 오버레이 회귀 검증

**Spec:** [spec.md](../spec.md)

**What to build:** 심화된 `BuildEngine` 액션 플래너와 단일 루프 `NativeCompilerToolchain` 위에서 24개 전 스테이지(초반 규격 헤더 하네스, Stage `3-1` 증분 `Makefile`, 보너스 `B1` `-O2` / `B2` / `B3` `RV32IMF` FPU, Ch 3~5 물리 핀 시나리오) 골든 빌드·검증 및 `Build Pipeline` 오버레이 UI 연동을 종단간 검증한다.

**Blocked by:** `02-retire-legacy-singular-artifact-and-cache-plumbing`

**Status:** ready-for-agent

- [ ] 전 24개 스테이지 골든 펌웨어 빌드 및 `Verification Scenario` 통과 회귀 테스트가 새로운 액션 플랜 Seam 위에서 100% 통과한다.
- [ ] `Build Pipeline` 오버레이(Stage 3 시각 빌드 설정 및 Stage 4 `Makefile` 의존성 그래프 인스펙터, `Cached`/`Rebuilt` 배지, `.o` 심볼 `T`/`U`/`t`, ELF Flash/SRAM 메모리 맵)와 하단 드로어 `.i Preview`/진단 카드 통합 테스트가 모두 통과한다.
- [ ] 전체 테스트 수트 및 타입체크가 회귀 없이 모두 통과한다.
