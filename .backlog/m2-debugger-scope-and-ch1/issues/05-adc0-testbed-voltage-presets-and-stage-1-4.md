# 05 — ADC0 단일 변환, Testbed CP/PP 전압 프리셋 & 스테이지 1-4

**Spec:** [spec.md](../spec.md)

**What to build:** `ADC0`(`0x4000_3000`, ~50-cycle 변환 지연, `CH0` CP 양극성 `0V=2048`/`1 LSB=8mV`, `CH1` PP 단극성 `0V=0`/`1 LSB=1mV`) 주변장치, `Sandbox Run` Testbed 수동 CP(`+12V/+9V/+6V/0V/-12V`)·PP 전압 프리셋 제어, 오실로스코프 `CP_VOLT`/`PP_VOLT` 아날로그 채널, 그리고 스테이지 `1-4. 아날로그 세계` 정수 `mV` 환산 검증을 완결하는 수직 슬라이스.

**Blocked by:** 03-floating-oscilloscope-and-snapshot-cursor, 04-uart0-serial-monitor-build-stage-2-and-stage-1-3

**Status:** ready-for-agent

- [ ] `Virtual MCU`에 `ADC0`(`0x4000_3000`, `+0x00 CR`, `+0x04 SR`, `+0x08 DR`)가 추가되어 `START` 쓰기 ~50 cycles 후 `EOC = 1` 및 12-bit `DR`(`CH0` CP 양극성 `0V=2048`/`1 LSB=8 mV`, `CH1` PP 단극성 `0V=0`/`1 LSB=1 mV`)을 갱신하고, `DR` 읽기 시 `EOC`를 클리어한다.
- [ ] `Sandbox Run` Testbed 제어 패널에 CP 전압 프리셋(`+12V`, `+9V`, `+6V`, `0V`, `-12V`) 및 PP 전압 프리셋 수동 토글이 추가되어 `ADC0` 측정값과 오실로스코프 `CP_VOLT`/`PP_VOLT` 아날로그 파형에 60Hz로 반영된다.
- [ ] `Reference Manual`에 `ADC0` 레지스터·비트필드 및 정수 `mV` 선형 환산 명세가 `1-4` 진입 시 해금되며, 정지/스냅샷 커서 시점의 32비트 비트필드 대조를 지원한다.
- [ ] 스테이지 `1-4`(`adc0_read_raw`, `adc0_read_cp_mv`, `adc0_read_pp_mv`) `Verify`가 `+12V`/`+9V`/`+6V`/`0V`/`-12V` CP 및 PP 경계값 정수 `mV` 환산을 검증하고 `1-5`를 해금한다.
- [ ] Vitest 통합 테스트에서 `ADC0` 50-cycle 지연/`EOC` 클리어/채널 선택, `1-4` 골든/오답(`EOC` 미폴링, 부호·오프셋 환산 오류) C 펌웨어 판정 및 Testbed 프리셋 연동이 검증된다.
