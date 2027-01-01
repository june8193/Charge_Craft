# Spec: Testbed 자극·텔레메트리 심 및 Testbed Plant 분리

## Problem Statement (문제 정의)

`Charge Craft`의 `Virtual MCU` 시뮬레이션과 `Testbed` 간 통신 및 오프칩 물리·프로토콜 모델링이 여러 모듈에 얕게 분산되어 있어, 새로운 제어 노브나 프로토콜 신호를 추가할 때마다 6~7개 모듈에 동일한 1줄 패스스루가 연쇄 증식하고 다음과 같은 실제 결함이 발생하고 있다:

1. **Worker 심 통과 시 V2G/SDP/TCP 실시간 텔레메트리 유실**: 프레임 델타 패킹/언패킹이 수십 개 평탄 필드를 수동 복사하는 구조여서, 최근 추가된 `SECC V2G`, `SDP`, `PLC0` TCP 피어 상태가 매 프레임 누락되고 실시간 `Testbed` UI가 항상 기본값으로 폴백된다.
2. **Testbed 제어 노브·프리셋 누수**: 개별 세터 명령, 스위치 분기, 래퍼 메서드, UI 콜백 props, 물리 입력 조건 분기가 동일한 스키마를 다섯 번 중복하고 있으며, 스테이지별 초기 `Testbed` 프리셋 설정이 최상위 UI 셸로 누수되어 있다.
3. **브레이크포인트 활성 시 CAN-FD / V2G 락스텝 중단**: 시뮬레이션 세션의 스텝 루프가 브레이크포인트 유무에 따라 서로 다른 경로를 타면서, 소스 브레이크포인트가 하나라도 설정되면 차량 `CAN-FD`와 지연된 `SECC V2G` 응답 스케줄링이 완전히 생략된다.
4. **스냅샷 읽기의 상태 변이 부작용**: 현재 스냅샷 조회(`getSnapshot`)가 내부에서 V2G 응답 펌핑을 호출해 BMS 전류와 PLC 수신 큐를 변경하는 읽기 부작용을 유발한다.
5. **Virtual MCU와 Testbed Plant 경계 혼재**: 온칩 MMIO 디코딩과 오프칩 물리 플랜트(컨택터 지연, `Inlet Lock` 기계 동작, EVSE CP PWM, 다이오드 단락, 글리치)가 한 모듈에 섞여 있고, 차량 `CAN-FD`·SLAC·SDP·V2G 간 교차 인터락이 다수의 콜백으로 얽혀 있어 ELF 없이 복합 결함 시나리오를 직접 검증하기 어렵다.

## Solution (해결 방안)

시뮬레이션 Worker/UI 간 얕은 중계 계층을 단일 **Testbed 자극 패치·스테이지 프리셋 심(seam)**과 구조화된 스냅샷 전달로 심화하고, 온칩 `Virtual MCU`와 오프칩 **Testbed Plant**를 명확한 락스텝 심으로 분리한다.

1. **구조화 스냅샷 + Transferable 오실로스코프 버퍼**: 평탄 수동 필드 복사를 구조화된 `Virtual MCU` / `Testbed` 스냅샷 전달로 대체하면서 기존 60Hz 피크 보존 `Transferable` 오실로스코프 버퍼 전략은 유지해 V2G/SDP/TCP/DC HV Bus 텔레메트리 유실을 구조적으로 차단한다.
2. **단일 Testbed 자극 패치 & 스테이지 프리셋 적용**: 수동 `Sandbox` 조작, 스테이지 진입 프리셋 초기화, 자동 `Verification Scenario` 입력 주입이 모두 동일한 Testbed 자극 패치 심을 공유하도록 통합하고, UI 셸의 스테이지별 프리셋 누수를 시뮬레이션 계층으로 회수한다.
3. **단일 락스텝 전진 경로 & 순수 읽기 스냅샷**: 브레이크포인트 유무·단일 명령 스텝·소스 스텝에 관계없이 모든 사이클 전진이 동일한 `CAN-FD`/V2G 피어 스케줄링 경로를 거치게 하고, 스냅샷 조회는 어떠한 내부 상태도 변경하지 않는 순수 읽기로 전환한다.
4. **깊은 `Testbed Plant` 모듈 분리**: 온칩 MMIO 버스에서 오프칩 물리/전기 모델과 프로토콜 피어(`CAN-FD`, SLAC, SDP, V2G), 그리고 `S2 Switch`·`Inlet Lock`·BMS DC 릴레이·HV 버스 간 교차 인터락 및 통합 예정 사이클 시계를 단일 깊은 `Testbed Plant` 모듈 뒤로 모은다.

## User Stories (사용자 스토리)

1. As a DC 급속 충전 스테이지를 실습하는 플레이어, I want `Sandbox Run` 중에도 `SECC V2G`, `SDP`, `PLC0` TCP 피어 및 DC 고전압 버스 상태가 `Testbed`에 실시간으로 정확히 표시되길 원한다, so that 실제 펌웨어와 충전기 간 협상 및 전압/전류 변화를 즉시 관찰하며 디버깅할 수 있다.
2. As a Ch 4~8 프로토콜 펌웨어를 브레이크포인트로 디버깅하는 플레이어, I want 브레이크포인트를 걸어 둔 상태에서도 차량 `CAN-FD` 프레임과 지연된 `SECC V2G` 응답이 정상 락스텝 가상 시간에 맞춰 도착하길 원한다, so that 디버깅 모드가 통신 타이밍을 왜곡하지 않는다.
3. As a `Testbed`에서 결함을 주입하고 스테이지를 전환하는 플레이어, I want 수동 결함 토글과 스테이지 진입 초기 상태가 항상 `Verification Scenario`와 동일한 물리 모델 규칙을 따르길 원한다, so that 실험실 관찰 결과와 자동 채점 결과가 어긋나지 않는다.
4. As a 유지보수하는 개발자/에이전트, I want 새로운 `Testbed` 제어 노브나 프로토콜 텔레메트리 필드를 추가할 때 6~7개 파일의 1줄 패스스루를 복제하지 않고 최소 지점만 수정하길 원한다, so that 필드 누락 버그 없이 빠르게 기능을 확장할 수 있다.
5. As a 안전 인터락을 검증하는 개발자/에이전트, I want ELF 컴파일 없이 `Testbed Plant` 인터페이스만으로 조기 릴레이 투입·활선 개방·SLAC 해제·고전압 방전 인터락을 결정론적으로 테스트하길 원한다, so that 복합 AC/DC 결함 회귀를 빠르게 차단할 수 있다.

## Implementation Decisions (구현 결정사항)

- **시뮬레이션 트랜스포트 심 유지 (`ADR-0006`, `ADR-0007`)**: 프로덕션 `Worker` 어댑터와 테스트 `InProcess` 어댑터가 공유하는 `SimulationTransport` 심은 유지하고, 60Hz 피크 보존 `Transferable` 오실로스코프 버퍼 전송 규약을 보존한다.
- **구조화 스냅샷 전달 불변식**: `Virtual MCU` 레지스터 상태와 `Testbed` 물리/프로토콜 상태(`vehicleCanState`, `seccSlacState`, `seccSdpState`, `seccV2gState`, `plc0TcpPeer*` 등)를 수동 필드 나열 없이 구조화된 스냅샷 단위로 전송해 전송 계층에서의 조용한 필드 유실을 제거한다.
- **통합 Testbed 자극 패치 & 스테이지 프리셋**:
  - 개별 세터 커맨드, 중계 스위치 분기, 클라이언트 래퍼 메서드, UI 콜백 props, 물리 입력 조건 분기를 단일 패치 적용 명령으로 축소한다(Expand-Contract 순서로 마이그레이션 후 레거시 중계 제거).
  - 스테이지별 초기 `Testbed` 프리셋(EVCC 인렛 모드, CAN/SLAC/SDP/V2G 활성화, 기본 CP/PWM 등) 계산·적용 책임을 UI 셸에서 시뮬레이션 모듈로 이동한다.
- **단일 락스텝 전진 경로 & 순수 읽기 불변식 (`ADR-0003`)**:
  - 브레이크포인트 활성 여부와 무관하게 `step`, 명령 스텝, 소스 스텝 모두가 동일한 피어 스케줄링 규칙으로 `Virtual MCU`와 `Testbed Plant`를 함께 전진시킨다.
  - `getSnapshot()` 및 모든 조회 인터페이스는 시뮬레이션 상태·큐·BMS 전류를 변경하지 않는다.
- **`Virtual MCU ↔ Testbed Plant` 심 분리**:
  - `Virtual MCU` 측에는 명령 실행 코어와 순수 온칩 MMIO 디코딩만 남긴다(향후 Rust/WASM `McuCore` 어댑터 교체 심 보존).
  - `Testbed Plant`가 오프칩 물리 인렛/CP/PP/다이오드/글리치/컨택터, 차량 `CAN-FD` ECU, SECC SLAC/SDP/V2G 피어, 그리고 이들 간 교차 안전 인터락과 통합 예정 사이클 조회를 전담한다.
- **UI 용어 사전 동기화**: `Testbed` 제어 배선이나 표시 항목 설명이 달라지는 경우 `docs/ui-glossary.md`를 함께 최신화한다.

## Testing Decisions (테스트 결정사항)

- **검증 기준**: 내부 패스스루 메서드 수나 콜백 배선 세부사항이 아니라, `SimulationTransport` 왕복 결과·락스텝 가상 시간 전진·순수 읽기 불변식·`Testbed` 교차 인터락·UI 표시 정합성을 TDD(`Red → Green → Refactor`)로 검증한다.
- **사전 합의된 테스트 심 (Pre-agreed Test Seams — 사용자 승인 완료)**:
  1. **시뮬레이션 트랜스포트 공개 심 (`SimulationClient` + `InProcessSimulationTransport` / Worker 패킹 왕복)**:
     - *Catches*: Worker 프레임 패킹/언패킹 시 V2G·SDP·TCP·DC HV Bus 텔레메트리 유실, 자극 패치 및 스테이지 프리셋 적용 누락, Transferable 오실로스코프 버퍼 손상.
     - *Misses*: 실제 브라우저 Web Worker 스레드 직렬화 지연 및 React DOM 렌더링.
  2. **락스텝 시뮬레이션 세션 & Testbed Plant 공개 심 (`SimulationSession` + `TestbedPlant` 인프로세스 실행)**:
     - *Catches*: 브레이크포인트/스텝 디버깅 중 `CAN-FD`·V2G 응답 스케줄링 누락, `getSnapshot()` 호출에 의한 상태 변이, S2·인렛 잠금·BMS DC 릴레이·HV 버스 간 교차 인터락 결함.
     - *Misses*: Electron IPC 전송 및 UI 컨트롤 이벤트 바인딩.
  3. **Testbed UI 통합 심 (`TestbedStage` + `WorkbenchShell` RTL 렌더링)**:
     - *Catches*: 자극 패치 콜백 배선 누락, 실시간 DC HV Bus/V2G 상태 표시 회귀.
     - *Misses*: 실제 60fps 캔버스 페인트 성능.
- **참고할 기존 테스트 패턴 (Prior Art)**: 시뮬레이션 루프 컨트롤러, 시뮬레이션 클라이언트, 시뮬레이션 세션, 디버거 세션, EVSE 테스트베드 모델, SECC V2G 응답기, 샌드박스 테스트베드 및 SLAC 테스트베드 컨트롤 테스트.

## Out of Scope (범위 제외 사항)

- 신규 EVCC/DC 커리큘럼 스테이지 또는 신규 프로토콜 추가
- Rust/WASM `McuCore` 어댑터 실제 구현
- MMIO 레지스터 디스크립터 카탈로그 통합 및 링버퍼 인덱스 개편(별도 피처 `mmio-register-catalog-and-ring-snapshot`에서 수행)

## Further Notes (기타 참고사항)

- 기존 40개 스테이지(`0-1 ~ ch8-cert`, `B1~B5`) 골든 회귀 및 전수 시뮬레이션 테스트는 모든 티켓 통합 후 반드시 통과해야 한다.
- 본 피처는 `mmio-register-catalog-and-ring-snapshot` 및 `curriculum-catalog-and-verifier-deepening` 작업 전에 완료하면 후속 변경 결합도가 크게 낮아진다.
