# 04 — `WorkbenchShell`·`AuxiliaryWindowView` 얇은 뷰 전환 및 정리

**Spec:** [spec.md](../spec.md)

**What to build:** `WorkbenchShell`과 `AuxiliaryWindowView`가 헤드리스 런타임 스냅샷 구독과 의도 명령 호출만 수행하는 얇은 뷰 바인딩이 되도록 전환하고, 이관 완료된 중복 React 상태·그림자 ref·4단계 수동 리셋 헬퍼·중복 해석 로직을 제거한다.

**Blocked by:** 03-headless-auxiliary-window-sync-state-machine

**Status:** resolved

- [x] `WorkbenchShell`의 시뮬레이션·빌드·디버그·보조 창 상태 관리와 4단계 수동 리셋 체인이 제거되고 헤드리스 런타임으로 위임된다.
- [x] `AuxiliaryWindowView`의 중복 커리큘럼/파일/브레이크포인트/실행 줄 해석 로직이 제거되고 공유 헬퍼를 사용한다.
- [x] 타입체크, 단위 테스트, 워크벤치/보조 창/디버거/`Verify` 통합 E2E 테스트가 모두 통과하고 필요 시 `docs/ui-glossary.md`를 동기화한다.

## Comments

- **Verification note (macOS arm64 host):** `npm run typecheck`, `npm test` (`101/101` suites, `600/600` tests), `npm run build`, and `27/27` non-clang renderer E2E tests (`MultiFileEditorAndTearOff`, `HomeScreenLaunch`, `HomeScreenSaveManager`, `StageGoalDialogWorkflow`, `SpotlightWalkthrough`) passed, and `docs/ui-glossary.md` was synced. The 7 failing tests in those suites (plus the remaining `E2E_NATIVE_TESTS` suites requiring `clang` + `ld.lld` + RV32IM `libclang_rt.builtins.a`) failed strictly with `ToolchainNotFoundError` and remain pending verification on a host with `CHARGECRAFT_LLVM_BIN`.
- **Follow-up verification (macOS arm64 darwin LLVM 23.1.6-1 sidecar):** After adding `darwin` (`arm64`/`x64`) support to `scripts/setup-llvm-sidecar.mjs` and fixing the 2 caught E2E regressions (DWARF HardFault temp-path normalization and native `<dialog>` `cancel` event in `VerifyFeedbackWorkflow.test.tsx`), full native `npm run test:e2e` passed **58/58 suites (317/317 tests)**.
