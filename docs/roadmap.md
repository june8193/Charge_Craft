# Charge Craft MVP 개발 로드맵

이 문서는 확정된 기획·아키텍처([mvp-game-design/map.md](../.backlog/done/mvp-game-design/map.md), [GLOSSARY.md](../GLOSSARY.md), [ADR-0001](./adr/0001-rv32im-elf-emulation-for-virtual-mcu.md)~[ADR-0007](./adr/0007-desktop-only-electron-and-native-llvm-sidecar.md))를 **Electron 데스크톱 단독 타겟 · 네이티브 Clang/LLD 사이드카 · 수직 슬라이스(Tracer Bullet)** 방식으로 구현하기 위한 마일스톤 기준표다.

## 운영 리듬 (Just-in-Time)

1. 현재 마일스톤 1개만 `.backlog/<milestone-slug>/`에 `/to-spec-tickets`로 `spec.md` 및 티켓 발행
2. `/ticket-runner`로 TDD 구현 · 병렬 코드 리뷰 · 커밋 완수
3. Electron 앱을 직접 실행해 해당 마일스톤 스테이지를 플레이테스트하고 교훈 반영
4. 완료된 마일스톤을 `.backlog/done/<milestone-slug>/`로 아카이브하고 아래 체크박스 갱신 후 다음 마일스톤 발행

---

## 마일스톤 현황

- [x] **M0+M1** [`m1-vertical-slice-blinky`](../.backlog/done/m1-vertical-slice-blinky/spec.md) — 데스크톱 기반 구축 & 스테이지 `1-1(비트와 LED)` 첫 플레이 슬라이스 *(완료 · 아카이브, `electron-builder` 패키징 기반 선행 구축)*
- [x] **M2** [`m2-debugger-scope-and-ch1`](../.backlog/done/m2-debugger-scope-and-ch1/spec.md) — `UART0`·`ADC0`, 스텝 디버거, 플로팅 오실로스코프 & **Ch 1 완주**
- [x] **M3** [`m3-hal-build-ui-and-ch2`](../.backlog/done/m3-hal-build-ui-and-ch2/spec.md) — `IRQ_CTRL`·`TIM0` 위상 동기, Build 3단계 UI & **Ch 2 완주**
- [x] **M4** [`m4-make-ssot-and-ch3`](../.backlog/done/m4-make-ssot-and-ch3/spec.md) — 물리 핀 Seam 승계, `Make Subset Runner` SSOT & **Ch 3 완주**
- [x] **M5** [`m5-safety-master-and-release`](../.backlog/done/m5-safety-master-and-release/spec.md) — `EXTI`·`WDT`·2단계 `Fault Latch`, **Ch 4~5 완주** & Steam(Electron) 패키징

---

## 마일스톤별 상세 범위

### M0+M1. `m1-vertical-slice-blinky` (완료)
- **목표**: Electron 데스크톱 앱 실행 → `src/main.c` 편집·로컬 영속 저장 → 네이티브 `clang`/`ld.lld` 자동 빌드 → `10 MHz` `RV32IM` + `SYS`/`GPIO` 실시간 `Testbed` 구동 → 플로팅 `Datasheet` 열람 → `1-1` `Verify`(`-e __verify_main`) 통과까지 첫 E2E 플레이 개통.
- **상세**: [spec.md](../.backlog/done/m1-vertical-slice-blinky/spec.md)

### M2. `m2-debugger-scope-and-ch1`
- **목표**: **Ch 1(`1-1` ~ `1-5 POST` 인증) 전체 플레이 가능** + 파형·스텝 디버깅 코어 완성.
- **핵심 범위**:
  - 주변장치 추가: `UART0`(단방향 `TX`, `1-3` 완료 시 시리얼 모니터 영구 해금), `ADC0`(소프트웨어 단일 변환, 정수 선형 스케일 `0V = 2048`, `1 LSB = 8 mV`).
  - 디버깅 & 계측: `.debug_line`/`.symtab` 기반 줄 단위 브레이크포인트·Step 실행, 인터랙티브 32비트 MMIO 비트필드·전역변수 워치, 60Hz Min-Max 피크 보존 데시메이션 **플로팅 오실로스코프**(하단 마그네틱 스냅) + 이벤트 링버퍼 기반 **읽기 전용 스냅샷 커서**.
  - Build 2단계 & 진행 루프: `1-3` 이후 읽기 전용 `mcu.h` 및 규격 계약 헤더 마운트, 비차단 회귀 배지, `Ch 1 Certification`(`1-5`) 누적 검증, `1-2`~`1-5` 스테이지 및 `Reference Manual` Ch 1 섹션·골든/오답 C 회귀 테스트.

### M3. `m3-hal-build-ui-and-ch2`
- **목표**: **Ch 2(`2-1` ~ `2-5 HAL 팩 인증` + 보너스 `B1`) 완주** — 선점형 인터럽트·위상 동기 타이머 및 다중 파일 분할 컴파일·링킹 마스터.
- **핵심 범위**:
  - 주변장치 & 준물리 확장: `IRQ_CTRL` + `crt0` 약한 심볼 C 벡터 테이블(`ISR_TIM0`, `ISR_ADC0`, `__enable_irq`/`__disable_irq`), `TIM0`(`PSC`/`ARR`/`CCR`, DC↔PWM 전환, `TRGO` 하드웨어 트리거), `Testbed` CP PWM `~5 µs` 에지 정착 과도구간 모델.
  - Build 3단계 & 에디터 확장: 다중 파일(`.h`/`.c`) 생성·분할, 보조 플로팅 에디터 Tear-off, `[2. Build Pipeline]` 글래스 오버레이(`.c`→`.o` 구성, 읽기 전용 `Makefile` 자동 미리보기, `.i`/`.o` 심볼 `T`/`U`/`t`/`.elf` Flash·SRAM 맵 인스펙터).
  - 스테이지: `2-1`~`2-5` 및 선택 보너스 `B1`(`-O2` 최적화 & `volatile` 함정), `Ch 2 Certification` 누적 검증.

### M4. `m4-make-ssot-and-ch3`
- **목표**: **Ch 2→3 채점 Seam 승계 + Build 4단계 `Makefile` SSOT 전환 + Ch 3(`3-1` ~ `3-4` + 보너스 `B2`) 완주**.
- **핵심 범위**:
  - 채점 Seam 승계: Ch 3부터 내부 `.h`/`.c` 시그니처를 완전 자율화하고, 플레이어 `Makefile`이 생성한 정식 `.elf`(`_start -> main`)를 **Virtual MCU 물리 핀·파형 시나리오**로만 채점·회귀.
  - `Make Subset Runner`: 변수(`=`, `:=`, `+=`, `$(VAR)`), 명시적/패턴 규칙(`%.o: %.c`), 자동 변수(`$@`/`$<`/`$^`), `.PHONY`, `mtimeSeq` 기반 `Rebuilt`/`Cached` 판정(Stale `.o` 버그 재현), `Makefile` 에디터 `Tab` 시각화 및 Quick Fix, `[Build Pipeline]`의 읽기 전용 인스펙터 전환.
  - EVSE 물리 프로토콜: `Testbed` CP 분압(+12V/+9V/+6V/0V/-12V)·PWM 듀티 공식·차량 다이오드($D_1$) 단락·스파이크 글리치 주입, Type 2 PP 코딩 저항 테이블(`1500/680/220/100 Ω`) 모델.
  - 스테이지: `3-1`~`3-4`(병렬 테크트리 포함) 및 선택 보너스 `B2`(64KB SRAM Linker Overflow).

### M5. `m5-safety-master-and-release`
- **목표**: **Ch 4~5(`4-1` ~ `5-2 AC EVSE 마스터 인증`) 전체 20+2 스테이지 완주** + 영속화 완전체 및 Steam 배포용 Electron 패키징.
- **핵심 범위**:
  - 안전 주변장치 & 준물리 완전체: `EXTI`(RCD AC `30 mA`/DC `6 mA` 고우선순위 즉시 선점), `WDT`(`KR` 킥, 타임아웃 시 하드웨어 리셋 및 `GPIO` 0 복귀 페일세이프, `SYS->RST_SR` 리셋 원인 판별), 컨택터 `~20 ms` 기계식 개폐 지연 및 `Aux` 릴레이 융착 결함, 과전류·NTC 과온도 ADC 센서.
  - **2단계 `Fault Latch`**(케이블 분리 복구형 vs 영구 `State F` `-12V` 래치형) 검증 시나리오 및 Ch 3~5 누적 `Chapter Certification` 스트레스 테스트.
  - `Reference Manual` 전 섹션 집필 완료 및 에디터 심볼 호버·점프 연동.
  - 영속화 & 배포 마무리: `Chapter Certification` 자동 마일스톤 스냅샷 Diff·복원 UI, `schemaVersion` 순차 업캐스터 & `needs_reverify` 패치 처리, 선택적 `.zip` 백업 내보내기/가져오기, OS별 최소 `clang`/`ld.lld` 사이드카 `extraResources` 번들링 Electron 패키징 및 전체 22개 스테이지 골든 펌웨어 회귀 수트.
