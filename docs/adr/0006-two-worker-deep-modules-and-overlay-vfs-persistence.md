# 2-Worker Deep Module 런타임 격리 및 오버레이 VFS·논리 리비전 영속화 아키텍처 채택

Status: accepted (partially superseded by [ADR-0007](./0007-desktop-only-electron-and-native-llvm-sidecar.md) — Build Worker 및 웹 IndexedDB 제거, 단일 Simulation Worker + 로컬 파일 영속화로 단순화)

`Charge Craft` MVP의 런타임은 모든 코어 모듈(`WorkspaceVfs`, `BuildEngine`, `SimulationSession`, `VerificationRunner`, `CurriculumRegistry`)을 DOM·Worker 무의존 순수 TypeScript Deep Module로 설계해 Vitest에서 In-Process Adapter로 직접 검증하고, 브라우저·Electron 실행 시에는 **Build Worker(Clang/LLD WASM)**와 **Simulation Worker(Zero-GC `TypedArray` 기반 `10 MHz` Lockstep `RV32IM` + `Testbed`)** 2개로 격리한다. Worker-UI 간 통신은 `SharedArrayBuffer` 대신 `COOP`/`COEP` 제약이 없는 **60Hz 피크 보존 데시메이션 프레임 배치(`Transferable`) + Canvas 직접 구독**으로 처리하고, Ch 1~2 규격 헤더 검증은 **`ld.lld -e __verify_main` 커스텀 엔트리 하네스**로 `main()` 충돌 없이 수행한다. 영속화는 **읽기 전용 시스템·규격 오버레이 VFS + 단조 논리 리비전(`mtimeSeq`) 소스 저장(`.o`/`.elf` 제외) + `Chapter Certification` 자동 스냅샷 + 표준 `.zip` 내보내기**로 확정한다.

## Considered Options

- **단일 백엔드 Worker 통합 (기각)**: 메시지 채널은 단순해지나 Clang/LLD WASM 컴파일 중 활성 시뮬레이션 루프가 일시 블로킹되고, WASM 메모리 예외가 시뮬레이션 세션에 전파될 수 있다.
- **`SharedArrayBuffer` 링버퍼 공유 및 초기 Rust/C WASM 시뮬레이터 코어 도입 (기각)**: `SharedArrayBuffer`는 GitHub Pages·itch.io iframe 등 정적/임베드 웹 호스팅에 `COOP`/`COEP` 보안 헤더 제약을 강제하며, `10 MHz`(`10 MIPS`) 클럭은 V8 JIT 위 Zero-GC `TypedArray` 순수 TS 인터프리터(`50~150 MIPS`)만으로 실시간 대비 5~15배 여유가 충분하다. 대신 내부 `McuCore` Seam을 분리해 추후 초고배속 회귀 가속이 필요할 때만 Rust/C WASM Adapter로 무중단 교체할 수 있게 열어 둔다.
- **에뮬레이터 `.symtab` 직접 점프 채점 또는 매 빌드 상시 백그라운드 회귀 (기각)**: `.symtab` 주소 직접 호출만으로는 C 헤더 함수 시그니처 불일치나 `static`/`extern` 링킹 계약을 정통으로 검증하지 못하며, 코딩·수동 실험 중 매 빌드마다 회귀를 돌리면 불필요한 연산·알림 소음이 발생한다.
- **암묵적 헤더 해시 증분 빌드 및 `.o`/`.elf` 바이너리 영속화 (기각)**: 컴파일러·러너가 `#include` 헤더 해시를 암묵적으로 추적하면 `Makefile`에서 `.h` 의존성을 누락했을 때 발생하는 핵심 학습 미션(`Stale .o` 버그)을 재현할 수 없으며, 수백 ms 내 재생성 가능한 `.o`/`.elf`를 세이브에 포함하면 용량 비대화와 버전 호환성 부담만 커진다.
- **다중 프로필 슬롯 및 수동 체크포인트 UI 또는 무백업 단일 HEAD (기각)**: 다중 슬롯·수동 스냅샷 관리는 MVP UI 복잡도를 높이고, 반대로 스냅샷이 전혀 없으면 대규모 리팩토링 실패 시 복구가 어렵다.
- **2-Worker 순수 TS 코어 + 60Hz 피크 보존 배치 + `-e __verify_main` 링크 + 오버레이 VFS(`mtimeSeq`)·자동 인증 스냅샷·`.zip` 휴대 포맷 (채택)**: 무설치 웹 배포 호환성, 60fps 파형 반응성(`~5 µs` 글리치 보존), C 타입·링킹 검증 정합성, `Makefile` 증분 빌드 재현성, 웹↔Steam(Electron) 휴대성 및 리팩토링 안전망을 최소 인터페이스로 달성한다.

## Consequences

- `SimulationSession` Worker 루프는 16ms 프레임 배치 생성 시 단순 샘플 건너뛰기가 아니라 구간별 Min-Max 피크 보존 데시메이션을 수행해야 하며, React `WorkbenchStore`는 정지·브레이크포인트·`Verify` 실패·스냅샷 커서 선택 시점에만 디버그 상태를 동기화한다.
- `WorkspacePersistence`는 `schemaVersion` 순차 업캐스터 체인, 시나리오 리비전 변경 시 해금 취소 없는 `needs_reverify` 배지 전환, 해상도 변경 시 플로팅 창 좌표 자동 클램핑을 보장해야 한다.
