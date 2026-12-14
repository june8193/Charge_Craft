# 차량 EVCC 캠페인 전면 전환(M6~M8 경계) 및 Save Schema v5 마이그레이션

Status: accepted

`Charge Craft`의 중·후반부 커리큘럼(`Ch 3~5` 및 후속 챕터)을 충전기(EVSE) 시점에서 **차량 제어기(EVCC, Electric Vehicle Communication Controller) 시점**으로 전면 전환한다. 기초 MCU·HAL·분할 빌드 계층(`Ch 0~2`)의 학습 구조와 `0-1 ~ ch2-cert`(+ `B1`) 진행도는 그대로 보존하되, `Ch 0~2`의 기본 핀 라벨을 EVCC 기준으로 정렬하고 `SaveSchema`를 `CURRENT_SCHEMA_VERSION = 5`로 업캐스트한다.

## Considered Options

- **EVSE 캠페인을 유지하고 별도 EVCC 모드로 분기 (기각)**: 동일한 `Ch 0~2` 기초 HAL 위에 두 개의 상이한 메인 캠페인을 병렬 유지하면 유지보수 비용과 UI·세이브 복잡도가 급증하며, 플레이어가 인렛 제어 → CAN-FD/E2E → AC/DC 충전 통합까지 하나의 일관된 추상화 사다리로 학습하기 어렵다.
- **기존 v4 세이브의 Ch 3+ 진행도를 강제 초기화(`not_started`) (기각)**: 기존 플레이어의 작업 파일과 인증 기록을 파괴하지 않으면서 새 EVCC 시나리오 재검증을 유도해야 한다.
- **차량 EVCC 단일 캠페인 전환 + M6~M8 마일스톤 분할 + Save v4→v5 비파괴 `needs_reverify` 이관 (채택)**:
  - **Ch 0~2 핀 라벨 EVCC 정렬 및 호환성 유지**: `Pin 0`은 `S2_SWITCH`, `Pin 3`은 `INLET_LOCK_CMD`, `Pin 8`은 `INLET_LOCK_FB`, `ADC0 CH3`은 `INLET_TEMP`로 커리큘럼·`Reference Manual`·`Testbed` 기본 라벨을 통일한다. 기존 `0-1 ~ ch2-cert`의 C 검증 심볼과 통과 조건은 회귀 없이 유지한다.
  - **M6~M8 마일스톤 경계**:
    - **M6 (EVCC 인렛 · CAN-FD & E2E · AC 완속 통합)**: `Ch 3`(TIM0 입력 캡처 기반 CP 1 kHz PWM 듀티 측정, `S2` 스위치 `State B ↔ C`, `PP/PD` 감지 및 인렛 잠금), `Ch 4`(`CAN0 0x4000_8000` CAN-FD 64B, `VCU/BMS/OBC` Intel LE / Motorola BE DBC 매트릭스, AUTOSAR E2E Profile 5 `CRC-16 0x1021` + `8-bit AC` + 암묵적 `Data ID`, CAN-FD/E2E 모니터 UI), `Ch 5`(VCU 기어 `P` 인터락, 인렛 과온도 `>85 °C` 100 ms 차단, `WDT` + 2단계 `Fault Latch`, `min(CP, PP, BMS)` AC 완속 통합 `ch5-cert`).
    - **M7 (HLC & ISO 15118-2 AC/DC 준비)**: `CP 5%` HLC 분기, `PLC0 (0x4000_9000)` 모뎀 FIFO/TCP 소켓, ISO 15118-3 SLAC Initiator, IPv6/UDP SDP Client(`15118`), TCP V2GTP(`0x8001`), `<v2g_exi.h>` ISO 15118-2 EIM 세션 및 PLC/V2G 패킷 분석기 UI.
    - **M8 (DC 급속 충전 & 최종 마스터 인증)**: `Ch 8` DC 급속 시퀀스(`CableCheck`, `PreCharge ±20V`, `CurrentDemand`, `WeldingDetection` & `<60V` 언락) 및 `Final EVCC Master Cert`.
  - **Save Schema `v4 → v5` 순차 업캐스터**: `SaveMigrationRegistry`에 `4 → 5` 단계를 추가해 `0-1 ~ ch2-cert` 및 `b1`의 `cleared` 상태·스냅샷·플레이어 소스(`files/`)·`circuits/`를 그대로 보존하고, 기존 v4 세이브의 Ch 3+(`3-1` 이후) `cleared` 이력은 비차단 `needs_reverify`로 전환한다.

## Consequences

- **비파괴 세이브 업그레이드**: `SaveDirectoryStore`는 v4 디렉토리 세이브 로드 시 `backups/`에 원본 백업을 생성한 뒤 `save.json`을 `schemaVersion: 5`로 갱신하며, `files/` SSOT 및 `snapshots/` 디렉토리를 훼손하지 않는다.
- **M6~M8 점진적 구현**: 후속 마일스톤(M6-02 이후, M7, M8)은 본 ADR에서 정의한 핀맵·메모리 맵·마일스톤 경계를 단일 기준으로 삼아 구현한다.
