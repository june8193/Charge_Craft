# 01 — 선언적 스테이지 정책 카탈로그 구축 및 Stage 3-1 buildVerify 일원화

**Spec:** [spec.md](../spec.md)

**What to build:** 커리큘럼 레지스트리에 24개 전 스테이지의 분류·순위·인증 라벨·회귀 그룹·시스템 오버레이 티어·스타터 정책·빌드 모드·역량 해금을 제공하는 선언적 스테이지 정책 카탈로그 인터페이스를 구축하고, Stage `3-1` 증분 `Makefile` 규칙 검증을 `BuildEngine.buildVerify` 본체 내부로 일원화한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] 24개 모든 플레이 가능 스테이지에 대해 카테고리(`normal` / `bonus` / `cert`), 진행 순위, `Chapter Certification` 배지 라벨, 소속 회귀 그룹, 빌드 모드(`auto` / `visual` / `makefile_ssot` 및 `-O2`·FPU 정책), 오버레이 헤더 티어를 스테이지 ID 정규식 없이 선언적 데이터로 조회할 수 있다.
- [ ] `{ activeStageId, stageProgress }`를 입력받아 빌드 UI·최적화·`Testbed` 계측기(`Oscilloscope`, `UART0`, 아날로그 프리셋, EVSE 결함 주입) 해금 상태를 일관되게 반환하는 역량 질의 메서드를 제공하고, 알 수 없는 스테이지 ID에는 안전한 기본값을 반환한다.
- [ ] `BuildEngine.buildVerify`를 직접 호출해도 Stage `3-1`에서 증분 `Makefile` 의존성 규칙 검증이 반드시 실행되며, 워크스페이스 서비스의 중복 Stage `3-1` 분기 래퍼가 `BuildEngine.buildVerify` 위임으로 통합된다.
- [ ] 커리큘럼 스테이지 정책 카탈로그 & `BuildEngine.buildVerify` 공개 인터페이스 심에서 24개 스테이지 정책 매트릭스 테스트, 비표준 스테이지 ID 방어 테스트, Stage `3-1` 직접 `buildVerify` 실패/성공 테스트를 작성해 통과하고 타입체크를 통과한다.
