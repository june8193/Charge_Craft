# 04 — Ch 4/7/8 `Snapshot Cursor` 과거 조회 E2E 검증 및 정리

**Spec:** [spec.md](../spec.md)

**What to build:** `CAN-FD`(Ch 4), `PLC/V2G`(Ch 7), DC 급속(Ch 8) 시나리오 실행 후 파형 `Snapshot Cursor`를 이동해 과거 레지스터·센서·결함 값이 UI `Watch & MMIO`까지 정확히 복원됨을 E2E 검증하고, 마이그레이션 후 남은 평탄 레지스터 중복 필드를 정리한다.

**Blocked by:** 03-derive-mmio-bitfields-and-watch-panel

**Status:** resolved

- [x] Ch 4(`CAN0`·`WDT`), Ch 7(`PLC0`), Ch 8(`S2 Switch`·`Inlet Lock`·결함 플래그) 실행 뒤 과거 시점 선택 시 레지스터·비트필드·센서·결함 값이 정확히 복원되는 E2E 테스트가 통과한다.
- [x] 마이그레이션 과정에서 남은 미사용 평탄 레지스터 맵·초기값·중복 컬럼 정의를 삭제한다.
- [x] 타입체크, 단위 테스트, 관련 E2E 테스트가 모두 통과한다.

## Comments

- **Verification note (macOS arm64 host):** In-process Ch 4/7/8 `Snapshot Cursor` E2E test (`tests/renderer/SnapshotCursorE2e.test.tsx`), `npm run typecheck`, `npm test` (`95/95` suites, `566/566` tests), and non-clang `--project e2e` renderer checks (`DebuggerWorkflow`/`OscilloscopeWorkflow`, `3 passed | 2 skipped`) passed. Compiler-backed native E2E suites requiring `clang` + `ld.lld` + RV32IM `libclang_rt.builtins.a` remain pending verification on a host with `CHARGECRAFT_LLVM_BIN`.
- **Follow-up verification (macOS arm64 darwin LLVM 23.1.6-1 sidecar):** After adding `darwin` (`arm64`/`x64`) support to `scripts/setup-llvm-sidecar.mjs`, full native `npm run test:e2e` passed **58/58 suites (317/317 tests)**, including `OscilloscopeAndRingBuffer`, `OscilloscopeWorkflow`, and `DebuggerWorkflow`.
