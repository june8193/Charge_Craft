# 02 — 툴체인 분할 컴파일 병렬 실행

**Spec:** [spec.md](../spec.md)

**What to build:** `NativeCompilerToolchain`의 `executePlan`이 독립적인 분할 컴파일 스텝(`.c` → `.o` 및 전처리)을 제한된 동시성으로 병렬 실행하도록 개선하여 멀티파일 C 프로젝트(Ch3~Ch5) 빌드 시간을 단축하되, 오류 판정·로그·오브젝트 수집 및 VFS 경로 검증 계약을 그대로 유지한다.

**Blocked by:** None — can start immediately

**Status:** resolved

- [x] 다수의 독립 컴파일 스텝이 포함된 빌드 플랜 실행 시 제한된 동시성(설정 가능한 기본 동시성)으로 병렬 컴파일되어 링크 입력 오브젝트와 전처리 결과가 빠짐없이 수집된다.
- [x] 컴파일·전처리·링크 중 어느 단계에서 실패하더라도 결정론적인 `failedStage`와 진단 로그를 반환하며 부분 실행 잔여 파일이 임시 작업 디렉터리 정리 후 남지 않는다.
- [x] VFS 경로 검증(경로 탈출 차단) 및 `windowsHide: true` / `shell: false` 보안·실행 계약이 모든 병렬 스텝에서 유지된다.
- [x] 툴체인 단위/통합 테스트에서 병렬 컴파일 성공·실패·동시성 제한 동작이 TDD로 검증된다.

## Comments
- **Commit:** `80c1bd0`
- **Measured:** `CompilerToolchain.test.ts` 15/15 passed (4.15s), `npm run typecheck` 0 errors (21s), `npm test` 37.49s (79 files, 486/486), `npm run test:e2e` 171.08s (42 files, 259/259; down from 256.63s).
- **Code Review:** 2 rounds — Standards 0 hard violations (refactored helpers), Spec 0 missing/wrong requirements.
