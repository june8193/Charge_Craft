# 05 — Testbed Plant 직접 인터락 검증 및 레거시 중계 정리

**Spec:** [spec.md](../spec.md)

**What to build:** ELF 컴파일 없이 `Testbed Plant` 공개 인터페이스를 통해 복합 AC/DC 결함 및 안전 인터락(조기 릴레이 투입 차단, 활선 개방, `<60V` 언락 가드, SLAC 케이블 해제, 브레이크포인트 중 통신 유지)을 직접 검증하고, 마이그레이션 기간 동안 남겨 둔 레거시 개별 패스스루 중계를 최종 제거한 뒤 전 스테이지 회귀를 통과시킨다.

**Blocked by:** 04-extract-testbed-plant-seam-from-peripherals-and-session

**Status:** resolved

- [x] `Testbed Plant` 공개 심만으로 복합 AC/DC 안전 인터락·결함 주입·자극 패치 적용을 검증하는 인프로세스 테스트를 추가한다.
- [x] Expand-Contract 과정에서 남겨 둔 중복 개별 세터 명령·래퍼·콜백 props·평탄 복사 잔여 코드를 삭제한다.
- [x] 단위 테스트, 타입체크, 그리고 40개 스테이지 골든 회귀를 포함한 전체 E2E 테스트가 통과한다.

## Comments

- **Verification note (macOS arm64 host):** `npm run typecheck`, `npm test` (`92/92` suites, `554/554` tests), and non-clang `--project e2e` tests (`7` files, `19 passed | 14 skipped`) passed. Compiler-backed native E2E suites (including `All22StagesGoldenRegression` and all `--project e2e` tests invoking `clang` + `ld.lld` + RV32IM `libclang_rt.builtins.a`) remain pending verification on a host with `CHARGECRAFT_LLVM_BIN`.
- **Follow-up verification (macOS arm64 darwin LLVM 23.1.6-1 sidecar):** After adding `darwin` (`arm64`/`x64`) support to `scripts/setup-llvm-sidecar.mjs`, full native `npm run test:e2e` passed **58/58 suites (317/317 tests)**, including all 40 stages in `All22StagesGoldenRegression.test.ts`.
