# 05 — 스테이지 1-1 Verify 채점 & 클리어 루프 완결

**Spec:** [spec.md](../spec.md)

**What to build:** `crt0_verify`(`ebreak` 상태 리포팅) 및 `ld.lld -e __verify_main` 하네스 링크 기반 `VerificationRunner`를 결합하여, 플레이어가 `1-1. 비트와 LED`에서 `Verify` 실행 시 타 비트 훼손 없는 `GPIO` 제어를 자동 검증하고, 실패 시 첫 실패 사이클에서 즉시 정지해 원인 분석 카드(`Datasheet` 딥링크 포함)를 띄우며, 통과 시 `1-1` 클리어 배지가 테크트리와 로컬 세이브에 영속 기록되는 완결 수직 슬라이스.

**Blocked by:** 03-rv32im-gpio-sandbox-and-live-testbed, 04-datasheet-manual-and-stage-briefing

**Status:** ready-for-agent

- [ ] `BuildEngine`이 플레이어 `src/main.c`를 수정하지 않고 캐시된 `main.o`와 `verify_harness_1_1.o` + `crt0_verify.o`를 `ld.lld -e __verify_main`으로 링크하며, `main()` 심볼 충돌 없이 규격 함수 시그니처 불일치·미정의 심볼을 실제 Clang/LLD 진단으로 잡아낸다.
- [ ] `VerificationRunner`가 `1-1` 시나리오 묶음(① `DIR` 출력 설정 및 인접 비트 보존, ② `STATUS_LED`/`FAULT_LED`/`CONTACTOR_COIL` 개별 ON/OFF 및 타 비트 무훼손, ③ `BSRR` 또는 비트 마스킹 연속 토글)을 `SimulationSession`에서 실행하고, 첫 실패 지점(`ebreak` 실패, `HardFault`, 또는 사이클 타임아웃)에서 즉시 시뮬레이션을 정지해 당시 `GPIO`/`Testbed` 상태와 실패 진단 카드(위반 규격 요약 + `Datasheet` 딥링크)를 반환한다.
- [ ] UI에서 `Verify` 버튼 클릭 시 `Simulation Worker`를 통해 검증이 실행되며, 실패 시 하단 진단 드로어에 실패 카드가 자동 표시되고 정지 시점의 `Testbed` 상태가 유지되며, 통과 시 `1-1` 클리어 상태가 `WorkspacePersistence`에 영속 저장되어 앱 재시작 후에도 테크트리와 체크리스트에 반영된다.
- [ ] Vitest 통합 회귀 수트에 `1-1` **골든 C 펌웨어**(원시 MMIO 비트 마스킹 및 `BSRR` 버전 모두 통과)와 **오답 C 펌웨어**(단순 `=` 대입으로 타 비트 훼손, `DIR` 미설정, `HardFault`, 무한 루프 타임아웃 각각 기대 실패 코드로 첫 지점 정지) E2E 테스트가 포함되어 전체 테스트와 타입체크가 통과한다.
