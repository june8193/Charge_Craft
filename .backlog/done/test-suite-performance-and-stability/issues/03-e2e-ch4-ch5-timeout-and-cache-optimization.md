# 03 — Ch4/Ch5 E2E 타임아웃 해소 및 증분 캐시 최적화

**Spec:** [spec.md](../spec.md)

**What to build:** Ch4 안전 스테이지 및 Ch5 통합 상태 머신·챕터 인증 E2E 스위트의 과도하게 짧은 하드코딩 타임아웃을 해소하고, 음수 회귀 검증 케이스들의 증분 빌드 캐시 재활용·케이스 구조 개선 및 E2E 워커 수 최적화를 통해 `npm run test:e2e`가 0 failures로 빠르고 안정적으로 통과하게 만든다.

**Blocked by:** 01-unit-project-isolation-and-promo-build-separation, 02-parallel-toolchain-compile-steps

**Status:** resolved

- [x] Ch4(`4-1`, `4-2`) 및 Ch5(`5-1`, `ch5-cert`) E2E 테스트의 모든 정상·음수 검증 시나리오가 타임아웃 없이 0 failures로 통과한다.
- [x] 음수 회귀 검증 시 변경되지 않은 공통 펌웨어 모듈 오브젝트를 불필요하게 매번 재컴파일하지 않으면서도, 각 결함 조건(Fault Latch 누락, 다이오드 체크 누락 등)에 대한 실패 판정이 정확히 유지된다.
- [x] 최적화된 E2E 워커 설정으로 `npm run test:e2e` 전체가 0 failures 통과하며, 기준 측정치(450.0s, 3 failures) 대비 실행 시간과 안정성이 모두 개선되었음을 측정 기록으로 남긴다.

## Comments
- **Commit:** `9410e98`
- **Worker Benchmark:** `--maxWorkers=2`: 180.55s (42 files, 259 tests, 0 failures) vs `--maxWorkers=4`: 111.46s benchmark / 104.93s `npm run test:e2e` (42 files, 259 tests, 0 failures — 76.7% faster than 450.0s / 3 failures baseline).
- **Also verified:** `npm run typecheck` 0 errors, `npm test` 41.64s (79 files, 486 tests, 0 failures).
- **Code Review:** Iteration 1 — Standards 0 hard violations, Spec 0 findings.
