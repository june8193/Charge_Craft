# 05 — 스테이지 3-2(Control Pilot) & 3-3(Proximity Pilot) 병렬 구현 및 검증

**Spec:** [spec.md](../spec.md)

**What to build:** `3-1` 클리어 후 병렬로 해금되는 `3-2. Control Pilot 프로토콜`과 `3-3. Proximity Pilot 케이블 용량 감지`의 물리 핀 검증 시나리오, `Reference Manual` IEC 61851-1 CP/PP 규격 섹션, 및 골든/오답 C 펌웨어 회귀 테스트를 완성하는 수직 슬라이스.

**Blocked by:** 04-stage-3-1-makefile-and-bonus-b2

**Status:** ready-for-agent

- [ ] `3-2` 물리 핀 검증 시나리오가 CP 상태(`A: +12V`, `B: +9V`, `C: +6V`, `E: 0V`, `F: -12V`, 비규격 `+3V` 차단), 스파이크 글리치 디바운싱, IEC 61851-1 PWM 듀티 공식(`10%~85%: D*0.6`, `85%~96%: (D-64)*2.5`), 그리고 $D_1$ 다이오드 `-12V` 음피크 감시(단락 시 충전 거부)를 검증한다.
- [ ] `3-3` 물리 핀 검증 시나리오가 Type 2 PP 코딩 저항 테이블(`1500 Ω → 13A`, `680 Ω → 20A`, `220 Ω → 32A`, `100 Ω → 63A`), $\min(I_{\text{EVSE\_rated}}, I_{\text{PP\_cable}})$ CP PWM 전류 제한, 그리고 케이블 단선(`Open`) 및 비규격(`Invalid`) 저항 시 충전 거부를 검증한다.
- [ ] 플레이어가 내부 `.h`/`.c` 시그니처를 자유롭게 변경하더라도 물리 핀·파형 Seam으로 `3-2` 및 `3-3`이 정상 채점된다.
- [ ] `Reference Manual`에 IEC 61851-1 CP 분압/듀티/다이오드 규격 및 Type 2 PP 저항 테이블 섹션이 추가되고 스테이지별 3단계 힌트가 제공된다.
- [ ] Vitest 회귀 테스트에서 `3-2`·`3-3` 골든 C 펌웨어 통과 및 오답(글리치 미디바운싱, 다이오드 미감시, PP 제한 초과) 실패 진단이 실제 `clang`/`ld.lld` + `SimulationSession`으로 검증된다.
