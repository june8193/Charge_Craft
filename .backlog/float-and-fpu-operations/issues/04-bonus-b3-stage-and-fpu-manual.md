# 04 — Ch 4 보너스 스테이지 `⭐ B3` 신설 및 FPU 비교 매뉴얼/용어 가이드

**Spec:** [spec.md](../spec.md)

**What to build:** Chapter 4 `4-2` 클리어 시 해금되는 선택 보너스 스테이지 `⭐ B3`(실시간 센서 필터 사이클 데드라인 및 `0.85` vs `0.85f` `double` 승격 2단 함정)와 `Makefile` `CFLAGS` 연동 정밀 사이클 계측 하네스를 추가하고, `1-5`/`ADC0` 안내를 완화하며 NXP S32K 대응 FPU 비교 매뉴얼·용어 가이드를 집필합니다.

**Blocked by:** `03-build-ui-watch-and-diagnostics`

**Status:** ready-for-agent

- [ ] Chapter 4의 `4-2` 클리어 시 선택 보너스 스테이지 `⭐ B3`가 해금되고 수직 PCB 테크 트리 레이아웃에 겹침 없이 배치되며, `B1`·`B2`와 동일하게 `ch4-cert` 해금 조건·누적 회귀 대상·다음 메인 스테이지 자동 추천에서 제외된다.
- [ ] `B3` 진입 시 기존 플레이어 파일을 덮어쓰지 않고 전류/NTC 온도 실시간 필터 실험 모듈(초기 `double` 리터럴 상수 함정 포함)이 비파괴 주입되며, 브리핑·체크리스트·무페널티 3단계 힌트(정답 C 코드 직접 노출 금지)가 제공된다.
- [ ] `B3`에서 `Verify` 실행 시 플레이어 `Makefile`의 문법·모듈 규칙 및 추출된 `CFLAGS`(`-march`, 최적화 옵션 등)를 그대로 반영해 전용 사이클 계측 하네스를 빌드·실행함으로써, 기존 `main.c` 수정 없이 ① FPU OFF(`-march=rv32im`) 상태의 Soft-Float 사이클 예산 초과 실패, ② FPU ON(`-march=rv32imf`)이라도 `double` 리터럴 잔존 시 사이클 예산 초과 실패, ③ `-march=rv32imf` + `float` 리터럴(`f` 접미사) 또는 동등한 고정소수점 최적화 시 예산 내 통과 및 필터 정확도 검증이 E2E로 동작한다.
- [ ] 기존 `ADC0` 데이터시트와 `1-5` 브리핑의 `'float/double 금지'` 문구가 `'기본 RV32IM(FPU OFF)에서의 Soft-Float 오버헤드로 인한 정수(mV) 스케일링 권장'`으로 완화되고, `Reference Manual` 및 `Concepts & Help`(인라인 용어 매칭·심볼 인덱스 포함)에 FPU 유무 차이(NXP S32K11x vs S32K14x/31x 대응), 스타트업 FPU 활성화(`CPACR`/`mstatus.FS`) 및 ISR Stacking, `double` 승격(`-Wdouble-promotion`), 전력량 누적 정밀도 소실 및 `NaN` 안전 한계 섹션이 추가된다.
- [ ] 전체 스테이지 골든 회귀 수트에 `⭐ B3` 오답(Soft-Float / `double` 승격 예산 초과) 및 골든 통과 케이스가 추가되고 전체 유닛·통합 테스트와 타입체크가 모두 통과한다.
