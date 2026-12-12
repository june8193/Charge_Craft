# 01 — 명시적 빌드 액션 플랜 Seam 도입 및 Makefile 타겟·플래그 완전 반영

**Spec:** [spec.md](../spec.md)

**What to build:** `BuildEngine`이 시각 설정 빌드, Stage 4 `Makefile` 빌드, 검증 하네스(`__verify_main`) 빌드를 모두 명시적 컴파일·링크 액션 플랜으로 생성하도록 심화하고, `NativeCompilerToolchain`의 중복 일반/검증 루프를 단일 액션 플랜 실행 루프로 통합하여 Stage 4 `Makefile`의 커스텀 `.o` 타겟 경로와 규칙별 개별 컴파일 플래그가 손실 없이 컴파일·링크되게 한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] `BuildEngine`이 각 컴파일 스텝의 정확한 소스 경로, 출력 `.o` 경로, 전처리 `.i` 경로, 스텝별 컴파일 인자, 재사용 캐시 `.o` 맵 및 링크 스텝(엔트리 심볼, 스타트업, 링크 `.o` 순서)을 명시적 액션 플랜으로 생성한다.
- [ ] Stage 4 `Makefile`에서 `build/<src>.o`가 아닌 커스텀 `.o` 경로(예: `build/gpio.o`)나 타겟별로 서로 다른 `-D`/`-O2`/`-march=rv32imf` 플래그를 지정한 규칙이 실제 네이티브 `clang`·`ld.lld`를 통해 정상 컴파일·링크되고 실행 가능한 ELF를 생성한다.
- [ ] `Makefile` 증분 빌드의 `Cached`/`Rebuilt` 판정과 헤더 의존성 누락 시 `Stale .o` 재현 동작이 커스텀 `.o` 타겟 경로에서도 정확히 유지된다.
- [ ] `NativeCompilerToolchain`이 일반 빌드와 검증 하네스 빌드를 단일 임시 디렉토리 실행 파이프라인(`execFile`, `shell: false`, `validateVfsPath` 검증)으로 처리하며 경로 탈출 시도를 차단한다.
- [ ] `BuildEngine` + `NativeCompilerToolchain` 통합 빌드 파이프라인 심에서 커스텀 `Makefile` `.o` 경로·타겟별 플래그·하네스 검증·경로 보안 테스트 및 타입체크를 통과한다.
