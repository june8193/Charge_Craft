# Spec: 메인-렌더러 워크스페이스 Seam 엄격화 및 변경분(Delta) 저장 동기화 (Strict Workspace Seam & Delta Save)

## Problem Statement (문제 정의)

`Charge Craft`의 렌더러와 Electron 메인 프로세스(및 테스트 인메모리 런타임)를 잇는 워크스페이스 브리지 Seam과 디렉토리 영속화 쓰기 경로에 다음과 같은 구조적 누수와 비효율이 존재한다:

1. **가짜 선택성(Fake Optionality)과 프로덕션 방어 분기 누수**: 실제 두 `Adapter`(Electron `preload` IPC 어댑터와 테스트용 인메모리 브리지 어댑터)는 모두 27개 메서드를 전부 구현하고 있다. 그러나 몇몇 구형 렌더러 테스트가 4개 메서드만 채운 수동 스텁 객체를 주입하기 위해 인터페이스 메서드 23개에 `?` optional 수식어를 붙여 두었고, 그 여파로 프로덕션 UI와 세이브 관리 훅 곳곳에 절대 실행되지 않는 약 90줄의 `!bridge.xyz` 방어 폴백 분기가 새어 나와 있다.
2. **복제된 28개 IPC 채널 문자열의 패리티 미검증**: Electron 샌드박스 제약으로 `preload` 스크립트에 28개 IPC 채널 문자열이 수동 복제되어 있으나, 이를 공식 계약 테이블 및 메인 IPC 핸들러 등록 목록과 1:1 대조하는 자동 검증이 없어 채널 추가·수정 시 런타임 누락 위험이 있다.
3. **레이아웃 조작마다 발생하는 전수 디스크 원자적 재기록 및 `mtimeSeq` 변조**: 플레이어가 사이드바를 접거나 분할선(Sash)을 드래그하거나 탭만 클릭해도 저장 호출이 발생하는데, 현재 저장 경로는 매번 인메모리 VFS에 파일을 다시 써서 호출자가 관리하던 `mtimeSeq`를 새로 덮어쓰고, 세이브 디렉토리의 **모든 `files/*` 소스 파일과 모든 불변 `Chapter Certification` `snapshots/<certId>/files/*` 파일**에 대해 임시 파일 생성 + 쓰기 + `rename`을 무조건 반복 수행하고 있다.

## Solution (해결 방안)

메인-렌더러 워크스페이스 Seam을 **엄격한 Non-Optional 2-Adapter 계약**으로 잠그고, 세이브 디렉토리 저장소가 실제 변경된 파일과 신규 스냅샷만 디스크에 기록하는 **변경분(Delta) 동기화**를 수행하도록 깊이를 더한다.

1. **변경분(Delta) 파일·스냅샷 동기화 및 `mtimeSeq` 보존**: 워크스페이스 서비스와 `SaveDirectoryStore`가 전달받은 `PlayerFileRecord`의 `mtimeSeq`를 변조 없이 그대로 보존하고, 디스크 동기화 시 내용이 실제로 달라진 `files/*`만 원자적 쓰기, 삭제된 경로만 제거, 이미 디스크에 존재하는 불변 `Chapter Certification` `snapshots/<certId>/`는 재기록을 건너뛰도록(신규 캡처분만 기록) 최적화한다.
2. **IPC 3자 패리티 검증 및 확장 가능한 인메모리 브리지 팩토리**: `ipcContract`↔`preload`↔`ipcHandlers` 간 28개 채널 리터럴과 노출 메서드 집합의 1:1 일치를 계약 테스트로 강제하고, `createInMemoryWorkspaceBridge`가 커스텀 저장소·툴체인·개별 메서드 오버라이드/스파이를 주입받을 수 있게 확장한다.
3. **Non-Optional 인터페이스 엄격화 및 죽은 폴백 제거**: 모든 렌더러 테스트의 4-메서드 수동 스텁을 인메모리 브리지 팩토리로 교체한 뒤 워크스페이스 브리지 인터페이스의 `?` 수식어 23개와 프로덕션 뷰의 죽은 `!bridge.xyz` 폴백 분기를 일괄 삭제한다.

## User Stories (사용자 스토리)

1. As a 워크벤치에서 패널 크기를 조절하거나 탭을 자주 전환하는 플레이어, I want 소스코드가 바뀌지 않은 레이아웃 변경 시 세이브 매니페스트(`save.json`)만 가볍게 갱신되고 내 `.c`/`.h` 소스 파일과 인증 스냅샷 파일들이 매번 디스크에 다시 쓰이지 않길 원한다, so that 불필요한 디스크 I/O 지연이나 백신·파일 잠금 경합 없이 매끄러운 UI 반응성을 경험할 수 있다.
2. As a 증분 `Makefile` 빌드를 학습하는 플레이어, I want 워크스페이스 자동 저장이 실행되더라도 내가 수정하지 않은 파일의 논리 리비전(`mtimeSeq`)이 임의로 바뀌지 않고 정확히 유지되길 원한다, so that 저장 전후로 증분 빌드 `Cached` / `Rebuilt` 판정이 흔들리지 않는다.
3. As a Electron IPC 기능이나 테스트를 수정하는 개발자/에이전트, I want 브리지 인터페이스의 모든 메서드가 타입 수준에서 보장되고 `preload` 채널 불일치가 테스트에서 즉시 잡히며 프로덕션 뷰에 가짜 스텁용 폴백 분기가 없길 원한다, so that 죽은 분기를 관리하느라 시간을 낭비하지 않고 타입 안전하게 기능을 확장할 수 있다.

## Implementation Decisions (구현 결정사항)

- **변경분(Delta) 디렉토리 동기화 및 `mtimeSeq` 보존 불변식**:
  - 워크스페이스 서비스가 저장 페이로드를 수신할 때 파일의 내용뿐만 아니라 전달된 `mtimeSeq`를 그대로 유지하여 인메모리 VFS 및 세이브 매니페스트 `domains.firmware.fileMeta`에 반영한다.
  - `SaveDirectoryStore`는 `files/` 동기화 시 기존 저장된 본문(또는 직전 동기화 캐시/디스크 읽기 비교)과 대조해 내용이 동일하면 `writeTextAtomic`을 호출하지 않고 건너뛰며, 추가·수정된 파일만 원자적으로 쓰고 사라진 키만 삭제한다.
  - `Chapter Certification` 스냅샷(`snapshots/<certId>/files/`)은 캡처 시점의 불변 스냅샷이므로, 이미 해당 `<certId>` 스냅샷 디렉토리와 매니페스트 엔트리가 존재하면 파일들을 재기록하지 않고 새로 추가된 인증 스냅샷만 기록하며 제거된 인증 키만 정리한다.
  - 레이아웃이나 진행도만 바뀐 저장 호출에서는 `files/*` 및 기존 `snapshots/*`에 대한 파일 쓰기 횟수가 `0`이어야 하고, `save.json`과 `saves/index.json`만 원자적으로 갱신된다.
- **IPC 3자 계약 패리티 불변식 (`ADR-0007` 준수)**:
  - Electron `contextIsolation: true` 및 샌드박스 보안 모델을 그대로 유지한 채, `preload`가 노출하는 브리지 객체의 메서드 키 집합과 사용 채널 문자열이 `ipcContract`의 공식 정의 및 `ipcHandlers`의 등록 핸들러/리스너 채널과 완전히 일치함을 테스트에서 검증한다.
- **Non-Optional 워크스페이스 브리지 Seam**:
  - 브리지 인터페이스의 모든 메서드를 필수(non-optional)로 선언한다.
  - `createInMemoryWorkspaceBridge`는 `{ storage?, toolchain?, overrides? }`(기존 단일 `toolchain` 인자 호출과의 하위 호환 또는 일괄 전환 지원)를 받아, 특정 메서드만 스파이하거나 커스텀 에러를 주입해야 하는 렌더러 테스트도 부분 스텁 대신 완전한 인메모리 어댑터 위에서 오버라이드만 얹어 작성한다.
  - 최상위 워크벤치 셸, 세이브 관리 훅, 보조 창 뷰, 타이틀바/업데이트 배너 등에 퍼져 있던 `bridge.method?.(...)` 옵셔널 체이닝과 `if (!bridge.method)` 레거시 폴백 분기를 제거한다.

## Testing Decisions (테스트 결정사항)

- **검증 기준**: 저장소 포트에서 실제로 발생한 원자적 쓰기/삭제 키 집합과 저장 왕복 후의 데이터·`mtimeSeq` 일치 여부, 그리고 IPC 계약 패리티 및 실제 브리지 어댑터를 통한 UI 통합 동작을 검증한다.
- **사전 합의된 테스트 심 (Pre-agreed Test Seams — 사용자 승인 완료)**:
  1. **V4 세이브 저장소 · 워크스페이스 서비스 Delta 저장 심** (쓰기/삭제 호출 계측 `StorageBackend` + 워크스페이스 서비스):
     - *Catches*: 레이아웃/패널 토글 저장 시 불필요한 `files/*` 및 기존 `snapshots/*` 원자적 재기록, 저장 왕복 시 `PlayerFileRecord.mtimeSeq` 변조·초기화, 실제 소스 수정·파일 추가·이름 변경·삭제·신규 인증 스냅샷 추가 시 디스크 미반영 회귀.
     - *Misses*: Electron 프로세스 간 IPC 직렬화.
  2. **메인-렌더러 IPC 채널 패리티 & 엄격 브리지 계약 심** (`ipcContract` + `preload` + `ipcHandlers` + `createInMemoryWorkspaceBridge`):
     - *Catches*: `preload` 내 복제 채널 문자열 오타·누락, 메인 핸들러 미등록 채널, 브리지 메서드 키 불일치, non-optional 전환 후 렌더러 세이브·보조 창·업데이트 동작 회귀.
     - *Misses*: 패키징된 Electron 실행 파일의 원격 업데이트 서버 HTTP 통신.
- **참고할 기존 테스트 패턴 (Prior Art)**: 앱/업데이트 IPC 계약 테스트, 다중 세이브 리포지토리 계약 테스트, 로컬 파일시스템 저장소 테스트, 홈 화면 세이브 관리 통합 테스트.

## Out of Scope (범위 제외 사항)

- Electron 샌드박스 해제 또는 `preload` 번들러 파이프라인 전면 교체
- 자동 저장 디바운스 지연 시간 사용자 설정 UI
- OS 외부 에디터 파일 수정 실시간 감시(`fs.watch`)

## Further Notes (기타 참고사항)

- 티켓 `01`(Delta 저장 및 `mtimeSeq` 보존)과 티켓 `02`(IPC 패리티 및 인메모리 브리지 팩토리 확장)는 서로 독립적인 프론티어 슬라이스이며, 두 티켓 완료 후 티켓 `03`에서 인터페이스 non-optional 잠금과 죽은 폴백 제거를 일괄 마감한다.
