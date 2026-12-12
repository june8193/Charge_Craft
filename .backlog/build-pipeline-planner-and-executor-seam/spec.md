# Spec: Build Pipeline 플래너 심화 및 컴파일러 툴체인 실행 Seam 축소 (Build Pipeline Planner & Toolchain Executor Seam)

## Problem Statement (문제 정의)

`Charge Craft`의 `Build Pipeline`은 초반 시각 빌드 설정(Stage 1~3)에서 후반 직접 편집 `Makefile` 단일 진실 원천(Stage 4 SSOT, `ADR-0004`)으로 점진 전환되며 네이티브 `clang`·`ld.lld` 사이드카(`ADR-0007`)로 베어메탈 `RV32IM`/`RV32IMF` ELF(`ADR-0001`, `ADR-0009`)를 생성한다. 그러나 현재 플래너(`BuildEngine`)와 실행기(`CompilerToolchain`) 사이의 Seam이 넓고 어중간하게 나뉘어 있어 다음과 같은 문제가 발생하고 있다:

1. **Stage 4 `Makefile` SSOT의 평탄화 손실 및 커스텀 `.o` 경로 링크 실패**: `BuildEngine`이 `MakeSubsetRunner`로 각 오브젝트 규칙의 타겟 `.o` 경로와 규칙별 컴파일 플래그를 정확히 파싱해 놓고도, 이를 다시 단일 전역 `BuildConfiguration`으로 합쳐 평탄화한 뒤 소스 경로 배열만 툴체인으로 넘기고 있다. 한편 `NativeCompilerToolchain`은 `Makefile`에 적힌 타겟 경로를 무시하고 무조건 `build/<src>.o` 경로로 컴파일하기 때문에, 플레이어가 유효한 커스텀 `.o` 경로(예: `build/gpio.o`)나 타겟별 개별 컴파일 플래그를 작성하면 링크 단계에서 파일을 찾지 못하거나 플래그가 뒤섞인다.
2. **일반 빌드와 채점 하네스 빌드의 실행 루프 중복**: `NativeCompilerToolchain` 내부에 일반 플레이어 빌드 루프와 `-e __verify_main` 검증 하네스 빌드 루프가 거의 동일한 임시 디렉토리 생성·VFS 파일 기록·스타트업 어셈블리 컴파일·소스 루프·링커 호출 코드를 중복 보유하고 있다.
3. **6개 모듈을 관통하는 레거시 단수 아티팩트 배선**: 단일 파일 시절 만들어진 `preprocessedSource`, `objectBytes`, 그리고 다중 소스일 때는 아예 무시되는 `cachedMainObjectBytes` 인자가 렌더러 → IPC 계약 → `preload` → IPC 핸들러 → 워크스페이스 서비스 → `BuildEngine` → `CompilerToolchain`까지 6개 모듈을 불필요하게 관통하고 있다.

## Solution (해결 방안)

모든 빌드 계획과 오브젝트 캐싱 책임을 `BuildEngine` **Deep Module** 안으로 모으고, `ToolchainRunner` / `NativeCompilerToolchain`은 명시적 **컴파일·링크 액션 플랜**만 격리 실행하는 좁고 깊은 실행기 Seam으로 단순화한다.

1. **명시적 빌드 액션 플랜 Seam**: `BuildEngine`이 시각 `BuildConfiguration`(Stage 1~3), 직접 편집 `Makefile`(Stage 4), 그리고 규격 헤더 검증 하네스(`__verify_main`) 모두를 동일한 형태의 **빌드 액션 플랜**(VFS 입력 파일, 각 컴파일 단위의 정확한 소스→`.i`/`.o` 출력 경로 및 개별 플래그, 재사용할 캐시 `.o` 바이트 맵, 스타트업·하네스 컴파일 스텝, 링크 대상 `.o` 순서 및 엔트리 심볼)으로 변환해 툴체인에 전달한다.
2. **Stage 4 `Makefile` 타겟 경로 및 규칙별 플래그 완전 보존**: `Makefile`의 각 오브젝트 규칙에 선언된 정확한 `.o` 타겟 경로와 타겟별 개별 컴파일 플래그(`-I`, `-D`, `-Wall`, `-O2`, `-Wdouble-promotion`, `-march=rv32imf` 등)가 손실 없이 네이티브 `clang` 컴파일과 `ld.lld` 링크에 그대로 반영된다.
3. **단일 툴체인 실행 파이프라인 및 경로 기반 통합 캐시**: `NativeCompilerToolchain`의 일반/검증 중복 루프를 단일 액션 플랜 실행 루프로 통합하고, 6개 모듈을 관통하던 `cachedMainObjectBytes`와 툴체인 단수 중복 필드를 경로 기반 아티팩트 맵(`objectsByPath`, `preprocessedByFile`)으로 일원화한다.

## User Stories (사용자 스토리)

1. As a Stage 4에서 직접 `Makefile`을 작성·실험하는 플레이어, I want 내가 `Makefile` 규칙에 지정한 오브젝트 출력 경로(예: `build/hal.o` 또는 `build/src/hal.o`)와 타겟별 컴파일 플래그가 그대로 컴파일러와 링커에 전달되어 정상 링크되길 원한다, so that `Makefile`이 이름뿐이 아닌 진짜 빌드 단일 진실 원천(SSOT)으로 동작한다.
2. As a 다중 파일 프로젝트를 반복 채점(`Verify`)하는 플레이어, I want 단일 파일 시절의 임시 캐시 인자 없이도 깔끔한 경로 기반 오브젝트 캐시와 단일 툴체인 실행기를 통해 빠르고 일관되게 검증 빌드가 수행되길 원한다, so that 다중 모듈 단계에서도 안정적이고 빠른 빌드 피드백을 받을 수 있다.
3. As a 빌드 파이프라인을 유지보수하는 개발자/에이전트, I want 빌드 규칙 해석은 `BuildEngine` 한 곳만, 네이티브 프로세스 실행은 `NativeCompilerToolchain` 단일 루프만 읽으면 이해할 수 있고 IPC 전반에 레거시 단수 캐시 인자가 없길 원한다, so that 새로운 컴파일러 진단이나 플래그를 추가할 때 수정 범위가 한 모듈 안에 국한된다.

## Implementation Decisions (구현 결정사항)

- **명시적 빌드 액션 플랜 인터페이스**:
  - `BuildEngine`에서 `ToolchainRunner`로 건네는 요청은 빌드 모드(시각 설정 vs `Makefile` vs 검증 하네스)에 무관한 명시적 실행 계획으로 표현한다:
    - 격리 작업 디렉토리에 기록할 파일 맵(모든 경로는 `validateVfsPath` 통과 필수),
    - 컴파일 스텝 목록(입력 소스/어셈블리 경로, 출력 `.o` 경로, 선택적 전처리 `.i` 출력 경로, 확정된 컴파일 인자 배열),
    - 미리 재사용할 캐시 오브젝트 바이트 맵(`Record<objectPath, Uint8Array>`),
    - 링크 스텝(링커 스크립트 경로, 링크 순서가 보존된 `.o` 경로 목록, 엔트리 심볼 `_start` 또는 `__verify_main`, 출력 `.elf` 경로, Soft-Float 빌트인 런타임 아카이브 링크 여부).
- **Stage 4 `Makefile` 충실도 및 증분 빌드 불변식 (`ADR-0004`, `ADR-0006`, `ADR-0009` 준수)**:
  - `MakeSubsetRunner`가 산출한 각 비-PHONY `.o` 스텝의 `target` 경로와 해당 레시피 명령에서 추출한 플래그를 전역 평탄화 없이 해당 컴파일 스텝에 직접 바인딩한다.
  - `Makefile`에서 `.h` 헤더 전제조건을 누락했을 때 기존 `.o`가 `Cached`로 판정되어 발생하는 교육용 `Stale .o` 재현 불변식은 100% 그대로 보존한다.
  - `-march=rv32im` 기본 Soft-Float 링크와 `-march=rv32imf -mabi=ilp32` 선택적 단정밀도 하드웨어 FPU + `crt0` `#ifdef __riscv_flen` 분기 호환성을 동일하게 유지한다.
- **보안 및 프로세스 격리 불변식 (`ADR-0007` 준수)**:
  - `NativeCompilerToolchain`은 항상 OS 임시 디렉토리 아래 격리 폴더(`mkdtempSync`)에서만 작업하고 종료 시 정리하며, `execFile`(`shell: false`, 인자 배열 직접 전달)만 사용해 명령어 인젝션과 워크스페이스 외부 경로 탈출을 원천 차단한다.
- **단수 레거시 필드 및 `cachedMainObjectBytes` 배선 제거**:
  - `ToolchainBuildOutput`에서 단수 `objectBytes`/`preprocessedSource` 중복을 제거하고 경로 기반 맵(`objectsByPath`, `preprocessedByFile`)과 `elfBytes`, `rawLog`, `failedStage`만 반환한다.
  - 렌더러 UI(`.i Preview` 등)에서 참조하는 대표 전처리 텍스트가 필요한 경우 `BuildSuccessResult` 생성 시 엔트리 소스의 `preprocessedByFile[entry]` 파생 값으로 제공하거나 UI가 맵을 읽도록 매끄럽게 연결하되, 렌더러→IPC→워크스페이스 서비스→`BuildEngine`→툴체인을 관통하던 `cachedMainObjectBytes` 인자는 완전히 제거한다.

## Testing Decisions (테스트 결정사항)

- **검증 기준**: 내부 요청 객체의 사소한 필드명이 아니라, 실제 네이티브 `clang`·`ld.lld` 사이드카를 통한 ELF 생성·심볼 테이블·메모리 맵·진단 파싱·증분 캐시 상태(`Cached`/`Rebuilt`) 및 커스텀 `Makefile` 링크 성공 여부를 검증한다.
- **사전 합의된 테스트 심 (Pre-agreed Test Seams — 사용자 승인 완료)**:
  1. **`BuildEngine` + `NativeCompilerToolchain` 통합 빌드 파이프라인 심** (실제 네이티브 `clang`/`ld.lld` 사이드카 및 격리 임시 디렉토리 + 빠른 단위 검증용 액션 플랜 실행 스파이):
     - *Catches*: Stage 4 `Makefile`의 커스텀 `.o` 출력 경로(예: `build/custom_dir/foo.o` 또는 `build/foo.o`) 및 타겟별 상이한 컴파일 플래그(`-DFOO=1` vs `-DFOO=2`) 누락/링크 실패, 증분 빌드 `Cached`/`Rebuilt` 판정 및 헤더 누락 `Stale .o` 시나리오 회귀, 일반 빌드·`__verify_main` 계약 하네스·`RV32IMF` FPU 빌드 회귀, 악성 상대 경로(`../`) 차단 누락.
     - *Misses*: `Build Pipeline` 오버레이의 React DOM 레이아웃 스타일.
- **참고할 기존 테스트 패턴 (Prior Art)**: 컴파일러 툴체인 통합 테스트, 빌드 엔진 및 `Makefile` 빌드 엔진 테스트, Stage 4 SSOT 및 Ch 4 B3 FPU 빌드 테스트, 전 24개 스테이지 골든 회귀 테스트.

## Out of Scope (범위 제외 사항)

- 실제 GNU Make 바이너리 번들링 또는 임의 셸 명령 실행 지원(`ADR-0004`, `ADR-0007` 보안 정책에 따라 제외)
- 플레이어의 `.ld` 링커 스크립트 직접 편집 기능
- 배정밀도 하드웨어 `RV32D` 명령어 지원(`ADR-0009`에 따라 제외)

## Further Notes (기타 참고사항)

- **Expand-Contract**로 안전하게 전환한다: 먼저 액션 플랜 실행기와 커스텀 `Makefile` 경로/플래그 지원을 도입해 기존 빌드·검증이 모두 통과하는 상태에서, 6개 모듈에 걸친 `cachedMainObjectBytes` 및 단수 중복 필드를 제거하고 전 스테이지 골든 회귀와 UI 오버레이를 최종 검증한다.
