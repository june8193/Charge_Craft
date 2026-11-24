# 03 — Ch 5 통합 EVSE 상태 머신, 2단계 Fault Latch 및 Final Certification

**Spec:** [spec.md](../spec.md)

**What to build:** `5-1`(통합 `State A↔B↔C↔E↔F` 상태 머신 및 1단계 케이블 분리 복구형 vs 2단계 영구 `State F` `-12V` `Fault Latch` 규칙)과 `ch5-cert`(`5-2 Final Certification — AC EVSE 마스터 인증`: Ch 3~5 누적 복합 스트레스 테스트)를 구현하여 전체 20+2 커리큘럼 플레이 루프를 완주한다.

**Blocked by:** 02-ch4-safety-stages-and-certification

**Status:** ready-for-agent

- [ ] `ch4-cert` 클리어 시 `5-1`이 해금되고 `5-1` 클리어 시 `ch5-cert`가 해금되도록 테크트리를 연결한다
- [ ] `5-1`에서 1단계 일시 오류($D_1$ 단락, 비규격 PP, 비규격 `+3V`)는 `State A(+12V)` 복귀 시 해제되어 재충전을 허용하고, 2단계 치명적 결함(릴레이 융착, RCD 트립, 과전류)은 케이블 분리·재연결(`A→B→C`)에도 영구 `State F(-12V)`를 유지하며 하드웨어 전원 리셋으로만 해제됨을 검증한다
- [ ] `ch5-cert`에서 정상 충전 전 주기, 충전 중 전류 제한 동적 변경, 다이오드 파괴 후 케이블 분리 복구, RCD/릴레이 융착 영구 래치, 돌발 PP 개방 `100 ms` 차단, 펌웨어 행 `WDT` 복구를 포함한 Ch 3~5 전체 누적 스트레스 시나리오를 단일 ELF로 통과 검증한다
- [ ] `5-1` 및 `ch5-cert`에 대한 브리핑, 3단계 온디맨드 힌트, 실패 진단 카드 딥링크 및 골든/오답 C 회귀 테스트를 추가한다
