# 01 — 선언형 MMIO 레지스터 디스크립터 카탈로그 구축

**Spec:** [spec.md](../spec.md)

**What to build:** Ch 0~8 전 주변장치(`SYS`, `GPIO`, `UART0`, `ADC0`, `IRQ_CTRL`, `TIM0` 및 `TIM0_IC*`, `EXTI`, `WDT`, `CAN0`, `PLC0` L2/TCP)의 주소, 이름, 리셋 값, 비트필드, 연속 `Uint32Array` 인덱스를 단일 선언형 카탈로그로 정의하고 기존 메모리 맵 상수와 1:1 정합성을 검증한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] 카탈로그가 `SYS`부터 `PLC0` L2/TCP까지 모든 공개 MMIO 레지스터와 비트필드 메타데이터를 중복 없이 포함한다(기존에 누락됐던 `PLC0` TCP 레지스터 포함).
- [ ] 각 레지스터에 중복 없는 고정 연속 인덱스와 초기 리셋 값이 부여되고, 연속 `Uint32Array` 레지스터 블록 크기·초기화 헬퍼를 제공한다.
- [ ] 기존 메모리 맵 주소 상수와 카탈로그 엔트리 간 1:1 정합성(주소 충돌 없음, 누락 없음)을 검증하는 단위 테스트가 통과한다.
