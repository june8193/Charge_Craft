# 03 — 물리 핀·파형 Seam 승계 및 EVSE CP/PP Testbed 준물리 모델

**Spec:** [spec.md](../spec.md)

**What to build:** Ch 3부터 `crt0_verify` 하네스 없이 정식 `_start -> main` ELF를 Virtual MCU 물리 핀·파형 입출력으로만 채점하는 Seam을 개통하고, `Testbed`에 IEC 61851-1 CP 분압(`+12V`/`+9V`/`+6V`/`0V`/`-12V`, `+3V` 비규격 방어)·$D_1$ 다이오드 단락·결정론적 스파이크 글리치 및 Type 2 PP 코딩 저항(`1500/680/220/100 Ω`) 모델과 UI 컨트롤을 구현하는 수직 슬라이스.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] `VerificationRunner`가 Ch 3+ 스테이지에 대해 `crt0_verify` 하네스 없이 플레이어 정식 ELF(`_start -> main`)를 `SimulationSession`에 로드하고, 가상 시간 타임라인에 따라 Testbed 물리 입력을 주입하며 `TIM0` CP PWM(주파수·듀티·DC 레벨) 및 `GPIO` 출력을 관찰해 합격/실패 및 실패 지점 스냅샷을 반환한다.
- [ ] `PeripheralBus` / Testbed 준물리 모델이 EV 상태별 CP 분압(`A: +12V`, `B: +9V`, `C: +6V`, `E: 0V`, `F: -12V`, 비규격 `+3V`), $D_1$ 다이오드 단락(음의 반주기 `-12V` 소실), 결정론적 스파이크 글리치 펄스를 정확히 모델링한다.
- [ ] Testbed PP 모델이 Type 2 코딩 저항(`1500 Ω → 13A`, `680 Ω → 20A`, `220 Ω → 32A`, `100 Ω → 63A`, `Open`, `Invalid`)에 대응하는 결정론적 분압 전압을 `ADC0_CH_PP`에 공급한다.
- [ ] `TestbedStage` UI에서 플레이어가 샌드박스 실행 중 EV 상태, PP 케이블 정격/단선/비규격, $D_1$ 다이오드 단락 및 CP 글리치 주입을 조작하고 현재 CP/PP 상태를 관찰할 수 있다.
- [ ] Vitest 코어/렌더러 테스트에서 정식 `_start -> main` ELF 물리 핀 타임라인 검증, CP/PP 분압 및 다이오드·글리치 주입 동작, Testbed UI 컨트롤 연동이 검증된다.
