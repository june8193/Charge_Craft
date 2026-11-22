# IEC 61851-1 완속 충전기 신호·안전 규격 및 가상 하드웨어 매핑 리서치

Type: research
Label: wayfinder:research
Status: resolved
Blocked by: none

## Question

교육용 AC 완속 충전기(IEC 61851-1 Mode 3 기준) 시뮬레이션을 설계하기 위해 반드시 반영해야 할 핵심 물리 신호 규격, 상태 전이 조건, 안전 보호 요구사항은 무엇이며, 실제 EVSE 보드에서 MCU 주변장치(GPIO, ADC, Timer/PWM, 인터럽트, Watchdog)는 이 신호들과 어떻게 연결되는가?

세부 조사 항목:
1. **Control Pilot (CP) 신호 규격**: State A(+12V), B(+9V), C(+6V), D(+3V), E(0V), F(-12V) 전압 레벨 및 허용 오차, 1kHz ±12V PWM 파형 조건, 듀티비(%) ↔ 최대 허용 충전 전류(A) 공식(6A~80A 구간), 차량 측 다이오드 유무 확인(-12V 음전압 피크 체크) 메커니즘.
2. **Proximity Pilot (PP) 케이블 용량 감지**: 플러그 저항값 표준 테이블(13A/20A/32A/63A 등)과 분압 저항 회로 ADC 측정 원리, EVSE 정격 전류와 PP 케이블 전류 중 최솟값으로 CP PWM을 제한하는 규칙.
3. **릴레이/컨택터 시퀀스 및 안전 보호**: 정상 충전 개시·종료 시 릴레이 개폐 타이밍 제약, 릴레이 융착(Welded Contactor) 감지용 보조 접점/전압 센싱 방식, 누전(RCD AC 30mA / DC 6mA)·과전류·과온도 트립 조건 및 폴트 래치(Fault Latch) 복구 규칙.
4. **교육용 추상화 구분**: 입문자용 게임에서 그대로 살려야 할 핵심 물리·프로토콜 디테일과 과도한 노이즈/예외 규격 중 단순화 가능한 영역 구분.

## Answer

상세 규격 보고서: [02-iec61851-evse-domain-research-report.md](../assets/02-iec61851-evse-domain-research-report.md)

### 핵심 규격 요약 및 의사결정 시사점

1. **Control Pilot (CP) 신호**:
   - EVSE 측 $R_1 = 1\text{ k}\Omega$와 차량 측 $R_2 = 2.74\text{ k}\Omega$, $R_3 = 1.3\text{ k}\Omega$(State C) / $270\ \Omega$(State D) 분압으로 **State A(+12V), B(+9V), C(+6V), D(+3V), E(0V), F(-12V)**가 형성된다.
   - 차량 연결(State B) 이후 **1kHz $\pm 12\text{V}$ PWM**을 출력하며, 듀티비 공식은 **$10\% \sim 85\%$: $I = D \times 0.6$ (6A~51A)**, **$85\% \sim 96\%$: $I = (D - 64) \times 2.5$ (51A~80A)**, **5%: HLC(디지털 통신)**이다.
   - 차량 다이오드($D_1$) 체크를 위해 음의 반주기 피크가 **$-12\text{V}$**인지 반드시 감시해야 한다.
2. **Proximity Pilot (PP) 케이블 감지**:
   - Type 2 기준 **$1500\ \Omega$(13A), $680\ \Omega$(20A), $220\ \Omega$(32A), $100\ \Omega$(63A)** 저항을 ADC 분압으로 읽어 $\min(I_{EVSE\_rated}, I_{PP\_cable})$로 CP PWM을 제한한다.
3. **안전 시퀀스 및 MCU 주변장치 매핑**:
   - S2 개방(State C/D $\to$ B) 또는 PP 개방 시 **100ms 이내** 컨택터 개방, 릴레이 융착(Aux 접점 불일치) 및 RCD(AC 30mA / DC 6mA) 트립 시 **영구 폴트 래치(State F)** 진입이 핵심이다.
   - **Timer-ADC 동기화**(양/음 피크 분리 샘플링), **EXTI/비교기 기반 즉시 차단**, **Watchdog 킥**을 게임 내 가상 MCU 주변장치로 반영하면 실무 임베디드 감각을 정확히 전달할 수 있다.
