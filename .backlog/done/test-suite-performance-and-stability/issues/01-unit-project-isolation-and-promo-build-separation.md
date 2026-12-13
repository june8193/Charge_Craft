# 01 — Unit 프로젝트 분리 및 프로모 빌드 검증 독립화

**Spec:** [spec.md](../spec.md)

**What to build:** `unit` 테스트 프로젝트에서 프로모/렌더러 프로덕션 풀 빌드 검증과 누락된 네이티브 LLVM 툴체인 테스트 10종을 분리하고, 번들 격리 검증이 렌더러 프로덕션 빌드를 중복 실행하지 않으면서도 독립 실행 및 릴리즈 검증에서 유지되도록 구성한다.

**Blocked by:** None — can start immediately

**Status:** resolved

- [x] `unit` 프로젝트 실행 시 실제 `NativeCompilerToolchain` 호출이나 프로덕션 Vite 풀 빌드가 수행되지 않는다.
- [x] `npm test`가 0 failures로 안정적으로 통과하며 실행 시간이 대폭 단축된다(기준 186.7s 대비 크게 감소).
- [x] 누락되었던 네이티브 툴체인 테스트 10종이 `e2e` 프로젝트에 포함되어 `npm run test:e2e`에서 실행된다.
- [x] 프로모 멀티페이지 빌드 및 Electron 렌더러 번들 격리 검증을 독립적으로 실행할 수 있으며, 기존 격리 불변식(프로모 토큰 비포함, 상대 에셋 경로 유효성)이 0 failures로 검증된다.

## Comments
- **Commit:** `7dec1ead8fbe613048a3f474f9ce90db840601c0`
- **Measured:** `npm test` 68.09s (79 files, 486 tests, 0 failures; vs 186.7s baseline), `npm run test:e2e` 256.63s (42 files, 254 tests, 0 failures), `npm run test:build-isolation:dist` 7.95s (1 file, 2 tests, 0 failures).
- **Code Review:** Iteration 1 — Standards 0 findings, Spec 0 findings.
