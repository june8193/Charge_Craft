# 02 — Stage 3-1 1축 정합화 및 B2 Makefile 연동 수정

**Spec:** [spec.md](../spec.md)

**What to build:** `3-1`이 미해금 IEC 61851-1 `State C` 규칙 없이 `Makefile` SSOT + `stale .o` 1축(1 kHz PWM·`STATUS_LED`)만으로 인게임 자족 완주 가능하고 `3-2+`의 53.3% 듀티와 누적 회귀 충돌을 일으키지 않도록 정합화한다. 동시에 `b2` 자연 진입 시 `b2_sram_lab` 모듈이 `Makefile` 빌드·링크 대상에 반영되거나 사전 검증되도록 하여 80 KB 오버플로 버퍼를 수정하지 않고 Verify가 즉시 PASS되는 버그를 차단한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] `3-1` 검증 시나리오와 브리핑/힌트/체크리스트가 `Makefile` SSOT + `stale .o` 해결(`make_lab_get_duty_permille()` 기반 1 kHz PWM 및 `STATUS_LED`) 1축에 집중되며, 잠긴 IEC CP/PP `State C` 검증을 요구하지 않는다.
- [ ] `3-1`의 `scenarioRev`가 증가되고, `3-2` ~ `ch3-cert` 정상 32A(53.3% 듀티) 펌웨어가 `3-1` 누적 회귀에서 오경보를 발생시키지 않는다.
- [ ] `3-1` 클리어 후 Tech Tree에서 `b2`로 자연 진입한 상태에서 아무 수정 없이 Verify를 실행하면 통과하지 않고 RAM Overflow 또는 `Makefile` 링크 누락 진단을 표시한다.
- [ ] `b2`에서 버퍼 크기를 64 KB SRAM 이내로 최적화하고 정상 빌드하면 Verify가 PASS하며, 관련 회귀 테스트가 모두 통과한다.
