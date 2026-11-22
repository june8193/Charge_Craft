# 가상 MCU 레지스터 모델 및 테스트베드 시뮬레이션 규격 결정

Type: grilling
Label: wayfinder:grilling
Status: open
Blocked by: 02, 03

## Question

[IEC 61851-1 완속 충전기 신호·안전 규격 및 가상 하드웨어 매핑 리서치](./02-iec61851-evse-domain-research.md)와 [플랫폼·엔진 및 C 실행 아키텍처 결정](./03-platform-and-c-execution-architecture.md)을 바탕으로, **Virtual MCU**의 주변장치·레지스터 복잡도(실제 STM32/AVR 스타일 대비 단순화 수준, 메모리 맵 구조, 인터럽트/타이머/ADC 동작 방식)와 시뮬레이션 시간 모델(결정론적 틱/사이클 진행, 배속, 일시정지·단일 스텝), 그리고 **Testbed**가 주입하는 물리 신호·결함 시나리오의 정밀도를 어떻게 정의할 것인가?
