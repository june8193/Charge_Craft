# 03 — 검증 시나리오 허점 보강 (3-2 글리치 · ch4-cert 1단계 복구)

**Spec:** [spec.md](../spec.md)

**What to build:** `3-2` 및 `ch3-cert`의 `200 µs CP 스파이크 글리치 디바운싱` 시나리오가 디바운싱을 구현하지 않은 오답 코드를 확실히 FAIL시키도록 강화하고, `ch4-cert`에 브리핑 제약 1번("1단계 일시 오류는 State A 복귀 시 해제") 검증 시나리오를 추가해 브리핑과 검증기 사이의 불일치를 해소한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] `3-2` 및 `ch3-cert`에서 디바운싱 없이 첫 샘플에서 즉시 폴트 차단하는 오답 펌웨어가 글리치 시나리오에서 확실히 FAIL한다.
- [ ] 3 ms 이상 디바운싱을 구현한 정상 Ch 3 펌웨어는 `3-2` 및 `ch3-cert`를 모두 PASS한다.
- [ ] `ch4-cert`에서 1단계 일시 오류(D1 단락 등)를 2단계 영구 `Fault Latch`로 오처리한 펌웨어가 `State A` 복구 검증에서 FAIL하고, 1단계 복구와 2단계 영구 래치를 올바르게 구분한 펌웨어는 PASS한다.
- [ ] 변경된 스테이지(`3-2`, `ch3-cert`, `ch4-cert`)의 `scenarioRev`가 증가되고 관련 검증 테스트가 모두 통과한다.
