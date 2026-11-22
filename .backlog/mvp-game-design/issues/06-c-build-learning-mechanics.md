# C 빌드 시스템 학습 메커니즘 및 단계별 도입 설계

Type: grilling
Label: wayfinder:grilling
Status: open
Blocked by: 03, 04

## Question

[플랫폼·엔진 및 C 실행 아키텍처 결정](./03-platform-and-c-execution-architecture.md)과 [코어 게임플레이 루프 및 모듈 재사용·리팩토링 방식 결정](./04-core-loop-and-module-reuse-mechanics.md)을 바탕으로, 전처리(`#include`, `#define`, 헤더 가드) → 다중 파일 분할 컴파일(`.c` → `.o`) → 링킹(`extern`/`static`, 심볼 중복/미정의 에러 해결, 정적 라이브러리 `.a`) → 빌드 스크립트(`Makefile` 또는 인게임 빌드 설정) 개념을 어떤 게임플레이 장치와 단계적 제약으로 자연스럽게 학습시킬 것인가? 플레이어가 직접 작성·조작하는 빌드 설정의 범위와 컴파일/링킹 에러 피드백 방식은 어떻게 설계할 것인가?
