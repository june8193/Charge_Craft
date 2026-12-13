# Spec: 테스트 스위트 성능 개선 및 타임아웃 안정화

## Problem Statement (문제 정의)

릴리즈 검증 4단계(`typecheck` → `test:all` → `electron:build` → `test:electron`) 전체 실행 시간이 약 15분 4초에 달하며, 실제 측정 과정에서 `unit` 테스트 6건(CPU 경합으로 인한 5초 기본 타임아웃)과 `e2e` 테스트 3건(과도하게 짧은 하드코딩 타임아웃 15s/30s)이 실패했습니다.

주요 병목과 불안정 원인은 다음과 같습니다:
1. **`unit` 프로젝트의 풀 빌드 및 네이티브 툴체인 혼재**: 프로모/렌더러 번들 격리 검증이 `unit` 프로젝트 안에서 Vite 프로덕션 빌드를 2회 실행하며 혼자 약 3분(177.6s)을 점유해, 나머지 `unit` 워커들과 CPU·메모리를 경합시켜 UI 테스트 5초 타임아웃을 유발합니다. 또한 네이티브 LLVM 툴체인(`NativeCompilerToolchain`)을 호출하는 테스트 10종이 `e2e` 분류에서 누락되어 `unit`에 섞여 있습니다.
2. **멀티파일 C 빌드 순차 실행 및 Ch4/Ch5 음수 검증 재컴파일**: `NativeCompilerToolchain`이 독립적인 `.c` → `.o` 분할 컴파일을 순차 실행하며, Ch4 안전 스테이지 및 Ch5 통합 상태 머신·챕터 인증 E2E 테스트가 매 음수 회귀 검증마다 새 VFS를 만들어 공통 펌웨어 모듈까지 처음부터 재컴파일합니다. 게다가 일부 테스트 타임아웃(15s/30s)이 프로젝트 기본값 대비 과도하게 짧아 간헐적 실패를 일으킵니다.
3. **Electron E2E 재기동 오버헤드 및 렌더러 중복 빌드**: `npm run test:electron`의 모든 스모크 테스트가 매번 Electron 앱을 새로 기동·종료(테스트당 17~22s)하며, 릴리즈 검증 전체에서는 `electron:build`와 번들 격리 검증이 동일한 렌더러 프로덕션 빌드를 중복 실행합니다.

## Solution (해결 방안)

테스트 계층(Unit / Native E2E / Build Isolation / Electron E2E)의 경계를 명확히 분리하고, 툴체인 분할 컴파일 병렬화 및 증분 캐시 재활용, Electron E2E 세션 효율화를 적용해 릴리즈 검증 전체가 0 failures로 안정적이고 빠르게 통과하도록 개선합니다.

## User Stories (사용자 스토리)

1. 개발자로서 `npm test`(Unit)가 프로덕션 풀 빌드나 네이티브 Clang/LLD 프로세스 경합 없이 30초 내외로 0 failures 통과하기를 원한다, so that 일상적인 TDD 사이클과 로컬 검증이 빠르고 결정론적으로 동작한다.
2. 개발자로서 `npm run test:e2e`가 Ch4 안전 스테이지 및 Ch5 통합 상태 머신·챕터 인증 검증을 포함해 타임아웃 없이 0 failures 통과하고, 멀티파일 C 프로젝트 컴파일 병렬화 및 증분 캐시 재활용으로 실행 시간이 단축되기를 원한다, so that 펌웨어·빌드 파이프라인 회귀 검증을 신뢰할 수 있다.
3. 릴리즈 담당자로서 프로모/렌더러 번들 격리 검증이 렌더러 프로덕션 빌드를 중복 실행하지 않으면서도 릴리즈 검증과 CI 워크플로우에서 빠짐없이 보장되기를 원한다, so that 배포 아티팩트 안전성을 유지하면서 빌드 시간을 절약한다.
4. 릴리즈 담당자로서 `npm run test:electron`이 핵심 상태 격리(초기 부트, 재시작 영속성, Playtest 데몬 생명주기)를 유지하면서도 불필요한 앱 재기동 비용을 줄여 더 빠르게 통과하기를 원한다, so that 릴리즈 전체 검증 시간을 단축할 수 있다.

## Implementation Decisions (구현 결정사항)

- **테스트 프로젝트 경계 재정의**:
  - `unit` 프로젝트는 순수 JS/TS/jsdom 테스트 전용으로 유지합니다.
  - 실제 네이티브 LLVM 툴체인(`NativeCompilerToolchain`)을 호출하는 모든 테스트는 `e2e` 프로젝트로 일원화합니다.
  - 프로모 멀티페이지 빌드 및 Electron 렌더러 번들 격리 검증은 `unit`에서 분리하여 독립 빌드 검증 명령으로 실행하고, `electron:build` 산출물을 재사용하거나 중복 빌드를 피하도록 구성합니다.
- **툴체인 분할 컴파일 병렬화**:
  - `NativeCompilerToolchain.executePlan`이 독립적인 컴파일 스텝(`.c` → `.o` 및 전처리)을 제한된 동시성(기본 2~4, 옵션 주입 가능)으로 병렬 실행합니다(ADR-0004, ADR-0007 준수).
  - VFS 경로 검증 불변식, 결정론적 오브젝트 수집 순서/키, 실패 시 `failedStage` 및 진단 로그 전파, 임시 작업 디렉터리 정리 계약을 그대로 유지합니다.
- **Ch4/Ch5 E2E 타임아웃 현실화 및 증분 빌드 최적화**:
  - 프로젝트 기본 타임아웃보다 짧게 하드코딩된 테스트 타임아웃을 제거하거나 현실화합니다.
  - Ch4/Ch5 음수 회귀 검증 시 변경되지 않은 공통 펌웨어 모듈 오브젝트를 `BuildEngine` 증분 캐시로 재활용하거나 케이스 구조를 정리해 불필요한 전체 재컴파일을 제거합니다.
  - E2E 테스트 워커 수를 실제 실행 시간 기준으로 벤치마크해 최적값을 적용합니다.
- **Electron E2E 세션 최적화 및 릴리즈 파이프라인 동기화**:
  - 초기 부트 격리, 재시작 영속성, Playtest 데몬·CLI 생명주기 검증은 독립 세션을 유지하되, 동일 앱 기동만으로 검증 가능한 워크벤치 스모크 시나리오의 불필요한 앱 재기동 비용을 줄입니다.
  - 로컬 릴리즈 검증 절차와 CI 릴리즈 워크플로우가 `typecheck`, `unit`, `e2e`, `electron:build`, 번들 격리 검증, `test:electron`을 누락과 중복 없이 수행하도록 동기화합니다.

## Testing Decisions (테스트 결정사항)

- 검증 기준: 내부 구현 세부가 아니라 테스트 러너 CLI 종료 코드, 빌드 출력 계약, 검증 시나리오 판정 결과, Electron UI 외부 동작을 기준으로 검증합니다.
- 핵심 모듈 및 테스트 심(Test Seam):
  - `테스트 러너 CLI 프로젝트 경계 심 (npm test, npm run test:e2e, 번들 격리 검증 명령)`: Catches 테스트 프로젝트 분류 누락, CPU 경합 타임아웃, 프로모·렌더러 번들 격리 위반 / Misses 개별 테스트 내부의 미세한 성능 퇴행.
  - `ToolchainRunner.executePlan 공개 인터페이스 심`: Catches 병렬 컴파일 시 오브젝트 수집 누락, 실패 단계 판정 오류, VFS 경로 검증 우회, 링크 입력 불일치 / Misses 호스트 OS 스케줄러에 따른 미세한 병렬 처리량 편차.
  - `BuildEngine + VerificationRunner E2E 심`: Catches 증분 캐시 오염으로 인한 음수 검증 오판(false positive/negative), Ch4/Ch5 Fault Latch·Chapter Certification 회귀 / Misses 렌더러 UI 상호작용 및 IPC 직렬화 오류.
  - `Electron E2E Playwright 하네스 심 (npm run test:electron)`: Catches 세션 재사용 시 상태 누수(state leakage), 메인·프리로드·렌더러 통합 및 보조 창 회귀 / Misses NSIS 인스톨러 패키징 및 자동 업데이터 흐름.
- *(위 심 목록은 Step 4에서 사용자 승인 시 `/ticket-runner`의 사전 합의된 심(Pre-agreed Seams)으로 사용됩니다.)*
- 참고할 기존 테스트 패턴(Prior art): Vitest 멀티 프로젝트 분리 패턴, BuildEngine 증분 캐시(`cachedObjectsByPath`) 계약 테스트, 격리된 임시 `userData` 디렉터리 기반 Electron 스모크 하네스.

## Out of Scope (범위 제외 사항)

- `mermaid`, `elk`, `cytoscape` 등 렌더러 서드파티 라이브러리 교체 또는 대규모 번들러 마이그레이션.
- Windows `windowsHide: true` 적용(이미 선행 완료).
- Virtual MCU 시뮬레이터 명령어 실행 엔진 자체의 알고리즘 재작성.

## Further Notes (기타 참고사항)

- 기준 측정치(2026-12-13, Windows 로컬):
  - `typecheck`: 20.7s (0 failures)
  - `unit`: 186.7s (6 failures — CPU 경합으로 인한 5초 타임아웃)
  - `e2e`: 450.0s (3 failures — Ch4 15s / Ch5 30s 타임아웃)
  - `electron:build`: 105.4s (0 failures)
  - `test:electron`: 141.0s (0 failures)
  - 합계: ~903.7s (약 15분 4초)
