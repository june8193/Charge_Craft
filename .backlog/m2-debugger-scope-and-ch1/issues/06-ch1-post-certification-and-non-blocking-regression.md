# 06 — 스테이지 1-5(Ch 1 Certification — POST) 누적 검증 & 비차단 회귀 배지

**Spec:** [spec.md](../spec.md)

**What to build:** Ch 1 보스 스테이지 `1-5. Ch 1 Certification — 보드 자가진단(POST)`(`bool post_run(void)`)을 구현해 `1-1`~`1-5` 누적 시나리오를 단일 코드베이스로 동시 검증하고, 일반 `Verify` 실행 시 기통과 Ch 1 스테이지 자동 재점검 결과에 따라 `Tech Tree`와 상단 HUD에 **비차단 회귀 배지**를 갱신하는 Ch 1 완결 수직 슬라이스.

**Blocked by:** 05-adc0-testbed-voltage-presets-and-stage-1-4

**Status:** ready-for-agent

- [ ] `1-5` 검증 하네스 및 `VerificationRunner`가 `bool post_run(void)` 계약(코일 OFF 시 `AUX==0` 확인, `ADC0` CP `+12V ± 1V` = `11000~13000 mV` 판정, PASS/FAIL LED 제어, `UART0` `POST:PASS CP=<mv>\n` 또는 `POST:FAIL AUX=<0|1> CP=<mv>\n` 출력)과 **`1-1`~`1-5` 누적 시나리오 전체**를 단일 코드베이스로 동시 검증한다.
- [ ] 일반 스테이지(`1-1`~`1-4`)에서 `Verify` 실행 직후 기통과한 Ch 1 스테이지 하네스를 자동 점검해, 회귀가 감지되더라도 스테이지 진행을 막지 않고 `Tech Tree`와 상단 HUD에 비차단 회귀 배지(통과/회귀 경고)를 갱신·영속 저장한다.
- [ ] `1-5` 통과 시 `Ch 1 Certification` 완료 상태가 `WorkspacePersistence`에 저장되고 `Tech Tree` 인증 배지가 활성화된다.
- [ ] Vitest 전체 회귀 수트에 Ch 1(`1-1`~`1-5`) 통합 골든 펌웨어(모든 누적 시나리오 통과) 및 `1-5` 오답 케이스(`AUX` 고착 미감지, CP 범위 이탈, 잘못된 `UART0` 리포트 포맷, 이전 스테이지 계약 회귀) E2E 테스트가 포함되어 전체 테스트(`vitest`)와 타입체크가 통과한다.
