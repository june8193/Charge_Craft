# MVP 소프트웨어 아키텍처 모듈 경계 및 프로젝트 저장 포맷 설계

Type: grilling
Label: wayfinder:grilling
Status: open
Blocked by: 07, 08, 09

## Question

[플랫폼·엔진 및 C 실행 아키텍처 결정](./03-platform-and-c-execution-architecture.md), [코어 게임플레이 루프 및 모듈 재사용·리팩토링 방식 결정](./04-core-loop-and-module-reuse-mechanics.md), [가상 MCU 레지스터 모델 및 테스트베드 시뮬레이션 규격 결정](./05-virtual-mcu-and-testbed-model.md), [C 빌드 시스템 학습 메커니즘 및 단계별 도입 설계](./06-c-build-learning-mechanics.md), [인게임 워크스페이스 UI/UX 레이아웃 프로토타입 및 확정](./07-workspace-ui-ux-prototype.md)과 커리큘럼·레퍼런스 설계([1차 완결(AC EVSE) 상세 커리큘럼 및 스테이지·테크트리 구성](./08-ac-evse-curriculum-and-tech-tree.md), [인게임 레퍼런스(데이터시트·규격서) 및 온보딩·힌트 전달 설계](./09-in-game-reference-and-onboarding.md))를 종합하여, 즉시 구현 스펙(`spec.md`)으로 전환 가능한 **Deep Module 아키텍처 경계(Seam)**와 **플레이어 프로젝트·진행도 저장 포맷**을 어떻게 확정할 것인가?

- 플로팅 멀티윈도우 워크스페이스 UI, `CompilerToolchain`·`Make Subset Runner` 샌드박스, Web Worker 기반 `Virtual MCU`·`Testbed` 시뮬레이터(읽기 전용 파형 스냅샷 링버퍼 포함), 2단계 `Verification Scenario` 채점·회귀 실행기, 커리큘럼·레퍼런스 레지스트리 사이의 모듈 인터페이스와 메시지 프로토콜은 어떻게 분리할 것인가?
- 플레이어의 단일 지속 C 워크스페이스(`include/`, `src/`, `Makefile`), 증분 빌드 캐시 메타데이터, 스테이지 해금·비차단 회귀·`Chapter Certification` 상태, 플로팅 창 레이아웃 좌표를 웹(IndexedDB/내보내기)과 Electron 데스크톱에서 어떤 스키마와 버전 마이그레이션 규칙으로 영속화할 것인가?
