# 02 — Ch 4 안전 보호 스테이지(4-1~4-3 병렬) 및 Ch 4 Certification

**Spec:** [spec.md](../spec.md)

**What to build:** `ch3-cert` 이후 Ch 4 다이아몬드 테크트리(`4-1` 100ms 차단 & 릴레이 융착, `4-2` EXTI RCD & 과전류/과온도, `4-3` WDT 워치독 & 리셋 복구 병렬 해금 → `ch4-cert`)와 각 스테이지의 `PhysicalPinVerifier` 정상/결함 시나리오, Ch 3~4 누적 `Ch 4 Certification` 스트레스 테스트, 그리고 Ch 4 골든/오답 C 회귀를 E2E 구현한다.

**Blocked by:** 01-safety-peripherals-and-quasi-physical-contactor

**Status:** ready-for-agent

- [ ] `ch3-cert` 클리어 시 `4-1`, `4-2`, `4-3`이 병렬 해금되고 세 노드를 모두 통과해야 `ch4-cert`가 해금되는 다이아몬드 테크트리를 구성한다
- [ ] `4-1` 검증 시나리오에서 S2/PP 개방 시 `~20 ms` 지연을 포함해 `100 ms` 이내 주 접점 차단(`t_ACoff1`)과 코일 `OFF` 후 `Aux` 고착 시 릴레이 융착 감지 및 영구 `State F` 래치를 판정한다
- [ ] `4-2` 검증 시나리오에서 RCD 트립 시 `ISR_EXTI` 즉시 차단·영구 `State F` 래치 및 과전류/NTC 과온도 `ADC0` 임계 초과 차단을 판정한다
- [ ] `4-3` 검증 시나리오에서 정상 루프 중 `WDT` 킥 유지, 무한 루프 행 주입 시 워치독 리셋 후 `GPIO` 0 자동 개방 및 `SYS->RST_SR` 판별 기반 안전 상태 진입을 판정한다
- [ ] `ch4-cert`에서 Ch 3 누적 프로토콜 시나리오와 Ch 4 전체 안전 스트레스 시나리오를 단일 정식 ELF로 동시 통과하는지 검증하고 비차단 회귀 추적을 연동한다
