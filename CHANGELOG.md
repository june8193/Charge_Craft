# Changelog

모든 주요 변경사항은 이 파일에 기록됩니다.
이 프로젝트는 [Semantic Versioning](https://semver.org/lang/ko/) 및 [Keep a Changelog](https://keepachangelog.com/ko/1.1.0/) 표준을 준수합니다.

---

## [1.0.0] - 2026-11-25

### Added
- **워크벤치 & 기본 빌드/에뮬레이션 (M1)**: Electron 데스크톱 워크벤치 셸, Overlay VFS 및 원자적 영속화, 네이티브 RISC-V Clang/LLD 빌드 엔진·듀얼 뷰 진단 드로어, RV32IM GPIO 샌드박스 에뮬레이터, 라이브 테스트베드, 플로팅 Datasheet 및 Stage 1-1 검증 루프 ([상세 스펙](.backlog/done/m1-vertical-slice-blinky/spec.md))
- **디버거, 오실로스코프 & Ch 1 (M2)**: 클래식 IDE 테마·로컬 폰트·윈도우 컨트롤, `.debug_line` 기반 스텝 디버거·브레이크포인트·MMIO/전역 변수 Watch, 60Hz min-max 데시메이션 플로팅 오실로스코프 및 스냅샷 커서, `UART0` 시리얼 모니터·`ADC0` 전압 프리셋, Ch 1 (`1-2`~`1-5` POST 인증) 및 비차단 회귀 배지 ([상세 스펙](.backlog/done/m2-debugger-scope-and-ch1/spec.md))
- **멀티파일 빌드 파이프라인, 인터럽트/타이머 & Ch 2 (M3)**: 멀티파일 VFS/빌드 파이프라인 및 분리형 보조 에디터, `[2. Build Pipeline]` 오버레이 및 `.i`/`.o`/`.elf` 인스펙터, `IRQ_CTRL` 선점형 디스패치 및 `crt0` C 벡터 테이블, `TIM0` 1kHz PWM·`TRGO`→`ADC0` 동기화, Ch 2 (`2-1`~`2-4`, `B1`, `ch2-cert`) 및 C & Build Guide ([상세 스펙](.backlog/done/m3-hal-build-ui-and-ch2/spec.md))
- **Makefile SSOT, 증분 빌드 & Ch 3 EVSE 프로토콜 (M4)**: `MakeSubsetRunner` 및 `mtimeSeq` 증분 빌드 엔진, Stage 4 `Makefile` SSOT 에디터(Tab 빠른 수정) 및 읽기 전용 파이프라인 인스펙터, Ch 3+ 물리 핀 Seam 및 EVSE CP/PP 준물리 테스트베드 모델, Ch 3 다이아몬드 테크트리 (`3-1`~`3-4`, `B2` SRAM 오버플로우) ([상세 스펙](.backlog/done/m4-make-ssot-and-ch3/spec.md))
- **안전 보호 완전체, Ch 4~5, 영속화 & Electron 패키징 (M5)**: `EXTI` RCD 선점 인터럽트, `WDT` 독립 워치독·`SYS->RST_SR`, 과전류/NTC `ADC0` 채널 및 `20 ms` 컨택터 지연·릴레이 융착 모델, Ch 4(`4-1`~`4-3`, `ch4-cert`) 및 Ch 5(`5-1`, `ch5-cert`) 통합 EVSE 상태 머신·2단계 Fault Latch, `Reference Manual` 전 섹션 및 에디터 심볼 호버·점프, `SaveEnvelope v2` 업캐스터·마일스톤 스냅샷 Diff/복원·`.zip` 백업, OS별 LLVM 사이드카 `extraResources` Electron 패키징 및 22-stage 골든 E2E 회귀 수트 ([상세 스펙](.backlog/done/m5-safety-master-and-release/spec.md))

### Fixed
- IPC 저장 시 `mtimeSeq` 단조 증가가 유지되도록 수정
