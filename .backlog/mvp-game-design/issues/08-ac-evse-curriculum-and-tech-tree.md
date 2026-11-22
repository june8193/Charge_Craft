# 1차 완결(AC EVSE) 상세 커리큘럼 및 스테이지·테크트리 구성

Type: grilling
Label: wayfinder:grilling
Status: open
Blocked by: 04, 05, 06

## Question

[코어 게임플레이 루프 및 모듈 재사용·리팩토링 방식 결정](./04-core-loop-and-module-reuse-mechanics.md), [가상 MCU 레지스터 모델 및 테스트베드 시뮬레이션 규격 결정](./05-virtual-mcu-and-testbed-model.md), [C 빌드 시스템 학습 메커니즘 및 단계별 도입 설계](./06-c-build-learning-mechanics.md) 결과를 바탕으로, 레지스터 비트 제어부터 사용자 정의 HAL, C 빌드 트러블슈팅·`Makefile` 해금, CP 전압/PWM, PP 저항 판독, 릴레이 융착·누전 보호 인터럽트, 최종 AC EVSE 충전 상태 머신까지 어떤 챕터·스테이지·테크트리 순서로 배치할 것인가? 각 챕터의 채점 경계(Seam), 핵심 **Verification Scenario**(정상 및 결함 주입), 그리고 **Chapter Certification** 마일스톤 구성을 확정한다.
