# 04 — 단일 `VerificationRunner` 심화 및 서브시스템 관측 매처 정리

**Spec:** [spec.md](../spec.md)

**What to build:** `ADR-0002`의 2단계 채점 심(Ch 0~2 하네스 vs Ch 3+ 물리 타임라인)을 유지한 채 두 실행기와 공통 진단 빌더를 단일 깊은 `VerificationRunner` 모듈 내부 심으로 통합하고, 240줄 평탄 관측 사다리를 서브시스템별 매처(GPIO/CP/PP/인렛·CAN-FD·PLC/V2G·DC HV 버스·결함)로 정돈한 뒤 40스테이지 골든 회귀를 통과시킨다.

**Blocked by:** 03-extract-chapter-verification-scenario-catalogs

**Status:** resolved

- [x] 외부 호출자는 단일 `VerificationRunner` 인터페이스를 통해 Ch 0~2 하네스와 Ch 3+ 물리 시나리오를 일관되게 실행한다.
- [x] 평탄 `checkObservation` 조건 사다리가 서브시스템별 응집된 매처로 정리되어 신규 프로토콜 관측 항목 추가 비용이 줄어든다.
- [x] 마이그레이션 후 남은 중복 헬퍼와 잉여 얕은 테스트를 정리한다.
- [x] 타입체크, 단위 테스트, 그리고 40개 스테이지(`0-1 ~ ch8-cert`, `B1~B5`) 골든 회귀를 포함한 전체 E2E 테스트가 통과한다.

## Comments

- **Verification note (macOS arm64 host):** `npm run typecheck`, `npm test` (`98/98` suites, `584/584` tests including direct `VerificationRunnerUnit.test.ts` covering harness + physical subsystem matchers and simultaneous-failure precedence), and byte-exact scenario parity checks passed. Compiler-backed native E2E suites (`All22StagesGoldenRegression` and `--project e2e` tests invoking `clang` + `ld.lld` + RV32IM `libclang_rt.builtins.a`) remain pending verification on a host with `CHARGECRAFT_LLVM_BIN`.
- **Follow-up verification (macOS arm64 darwin LLVM 23.1.6-1 sidecar):** After adding `darwin` (`arm64`/`x64`) support to `scripts/setup-llvm-sidecar.mjs`, full native `npm run test:e2e` passed **58/58 suites (317/317 tests)**, including `All22StagesGoldenRegression.test.ts`, `VerificationRunner.test.ts`, and `PhysicalPinVerification.test.ts`.
