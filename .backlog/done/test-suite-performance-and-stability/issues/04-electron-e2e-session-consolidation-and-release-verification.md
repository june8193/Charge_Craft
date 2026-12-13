# 04 — Electron E2E 세션 효율화 및 릴리즈 검증 파이프라인 동기화

**Spec:** [spec.md](../spec.md)

**What to build:** Electron E2E 스모크 스위트에서 상태 격리가 필수인 시나리오(초기 부트, 재시작 영속성, CLI 데몬 생명주기)는 독립 세션을 유지하면서 워크벤치 스모크의 불필요한 앱 재기동 비용을 줄이고, 로컬 릴리즈 검증 절차와 CI 릴리즈 워크플로우가 번들 격리 검증을 포함한 전체 검증을 중복 빌드 없이 수행하도록 동기화한다.

**Blocked by:** 01-unit-project-isolation-and-promo-build-separation, 03-e2e-ch4-ch5-timeout-and-cache-optimization

**Status:** resolved

- [x] `npm run test:electron`의 기존 검증 범위(초기 부트·스포트라이트, 코드 편집·시뮬레이션·검증 통과, 오실로스코프 팝아웃/도킹 복원, 재시작 영속성, 사이드바 리사이즈, Playtest 데몬·CLI 생명주기)가 모두 0 failures로 통과한다.
- [x] 세션 최적화 이후에도 테스트 간 상태 오염이 발생하지 않으며, 기준 측정치(141.0s) 대비 실행 시간이 단축된다.
- [x] 로컬 릴리즈 검증 절차와 CI 릴리즈 워크플로우가 `typecheck`, `unit`, `e2e`, `electron:build`, 번들 격리 검증, `test:electron`을 빠짐없이 실행하도록 정합성이 맞춰진다.
- [x] 개선 완료 후 전체 릴리즈 검증 1회 실행 시간을 재측정해 기준치(~15분 4초) 대비 개선 결과를 기록한다.

## Comments
- **Commit:** `2408159`
- **Full Release Verification (vs ~903.7s / ~15m 4s baseline, 9 failures):**
  - `typecheck`: 9.24s (vs 20.7s) — 0 errors
  - `npm test` (`unit`): 38.80s (vs 186.7s, 6 failures) — 79 files, 486 passed, 0 failures
  - `npm run test:e2e`: 100.30s (vs 450.0s, 3 failures) — 42 files, 259 passed, 0 failures
  - `npm run electron:build`: 35.54s (vs 105.4s) — 0 failures
  - `npm run test:build-isolation:dist`: 5.73s (previously 177.6s inside `unit`) — 1 file, 2 passed, 0 failures
  - `npm run test:electron`: 91.94s (vs 141.0s) — 7 passed, 0 failures
  - **Total:** **281.55s (~4m 42s)** — ~68.8% reduction, 0 failures.
- **Code Review:** 2 rounds — Standards 0 hard violations, Spec 0 findings.
