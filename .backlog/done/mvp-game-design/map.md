# Charge Craft MVP 기획·설계 맵

Label: `wayfinder:map`

## Destination

C 기본 문법을 아는 공학도·주니어 개발자가 가상 MCU 레지스터 제어부터 시작해 나만의 C 펌웨어 모듈(`.h`/`.c`)을 층층이 쌓아 올리며 **IEC 61851-1 기반 AC 완속 충전기(EVSE) 펌웨어**와 **C 빌드 시스템**을 마스터하는 인디 교육 게임(웹/Steam 배포 염두)의 **MVP 통합 기획·설계 스펙**을 완성한다. 이 맵의 끝에 도달하면 기술 스택, C 컴파일·시뮬레이션 아키텍처, UI/UX 레이아웃, 모듈 재사용 메커니즘, 1차 완결 커리큘럼에 대해 미결 의사결정이 남지 않아 곧바로 구현 스펙(`spec.md`)과 개발 티켓으로 전환할 수 있어야 한다.

## Notes

- **타겟 플레이어 및 성격**: C 기초 문법은 알지만 임베디드(레지스터·인터럽트·타이머), C 빌드 파이프라인(전처리·컴파일·링킹), EVSE 도메인은 처음인 공학도·주니어 개발자를 위한 대중적 인디 교육 게임.
- **확정된 플레이 경계**:
  - 하드웨어 회로 배선 퍼즐은 넣지 않는다. 보드·회로·계측기·EV 시뮬레이터는 시각적 반응·계측 환경(**Testbed**)으로 주어지며, 플레이어는 오직 **Firmware Module** 설계·구현·빌드에 집중한다.
  - **Abstraction Ladder**는 가상 MCU 레지스터(비트 연산) → 나만의 HAL 드라이버(`.h`/`.c`) → EVSE 프로토콜·안전 모듈(CP/PP/보호) → 전체 충전기 상태 머신 순으로 밑바닥부터 직접 쌓아 올린다.
- **벤치마킹 축**: *튜링 컴플리트*(신호/파형 시각화, 결정론적 테스트케이스 검증, 이전 결과물을 상위 단계 부품으로 조립하는 쾌감) + *농부는 대체되었다*(코드 에디터 중심 멀티윈도우 UX, 인게임 문서/테크트리 해금, 시각적 시뮬레이션 관찰).
- **참조 스킬**: 모든 세션은 시작 시 `GLOSSARY.md`를 읽고 용어 정제 시 `domain-modeling` 스킬을 활성화한다. 모듈 경계 설계 시 `codebase-design` 스킬을 참고하며, UI/UX 프로토타입 티켓 해결 시 구체적 시각 아티팩트(`generative_ui` 또는 HTML 목업)를 활용한다.

## Decisions so far

- [샌드박스 C 컴파일·링킹·실행 기술 리서치](./issues/01-c-toolchain-sandbox-research.md): 웹/Steam 환경에서 Clang WASM(`@yowasp/clang`) + RISC-V(`RV32IM`) 경량 에뮬레이터 + 웹 스택(CodeMirror 6/Electron·Tauri) 조합이 임베디드 교육·디버깅에 가장 유리함을 확인.
- [IEC 61851-1 완속 충전기 신호·안전 규격 및 가상 하드웨어 매핑 리서치](./issues/02-iec61851-evse-domain-research.md): CP 분압/PWM 듀티 공식, -12V 다이오드 체크, PP 저항 테이블, 100ms 컨택터 차단, 릴레이 융착/RCD 폴트 래치, Timer-ADC 동기화 등 핵심 표준 수치와 추상화 기준을 정리.
- [플랫폼·엔진 및 C 실행 아키텍처 결정](./issues/03-platform-and-c-execution-architecture.md): 웹 우선 + Electron 데스크톱 패키징, React/TS/CodeMirror 6/Canvas 2D·SVG, 베어메탈 RV32IM ELF + TS 에뮬레이터(경량 DWARF `.debug_line`), 커스텀 RISC-V Clang/LLD 단일 WASM Adapter(Freestanding C)로 확정([ADR-0001](../../../docs/adr/0001-rv32im-elf-emulation-for-virtual-mcu.md)).
- [코어 게임플레이 루프 및 모듈 재사용·리팩토링 방식 결정](./issues/04-core-loop-and-module-reuse-mechanics.md): 단일 지속 C 워크스페이스(플레이어 파일 100% 보존, 열린 `.h`/`.c` 진화), 수동 샌드박스 + 실패 시점 정지형 자동 검증 분리, 기초 규격 헤더 Seam → EVSE 물리 핀 Seam 승계형 비차단 회귀 및 챕터 인증으로 확정([ADR-0002](../../../docs/adr/0002-persistent-firmware-workspace-and-two-tier-grading-seam.md)).
- [가상 MCU 레지스터 모델 및 테스트베드 시뮬레이션 규격 결정](./issues/05-virtual-mcu-and-testbed-model.md): 클린 32비트 MMIO(C 벡터 테이블·`IRQ_CTRL`, `GPIO`/`TIM+TRGO`/`ADC`/`EXTI`/`WDT`/`UART TX`), 10MHz 단일 사이클 Lockstep 가상 시간, 결정론적 준물리 Testbed(~5µs 에지 정착·~20ms 컨택터 지연·시나리오 결함 주입)로 확정([ADR-0003](../../../docs/adr/0003-deterministic-lockstep-mcu-and-quasi-physical-testbed.md)).
- [C 빌드 시스템 학습 메커니즘 및 단계별 도입 설계](./issues/06-c-build-learning-mechanics.md): 4단계 빌드 도입(자동→헤더→파이프라인 UI→경량 Makefile SSOT), TS Make Subset Runner(`-I`/`-D`/`-Wall`, 증분 빌드 시각화), 아티팩트 인스펙터(`.i`/`.o`/읽기 전용 `.elf` 맵), 의도된 트러블슈팅 미션 및 듀얼 에러 뷰로 확정([ADR-0004](../../../docs/adr/0004-progressive-build-pipeline-and-make-subset-ssot.md)).
- [인게임 워크스페이스 UI/UX 레이아웃 프로토타입 및 확정](./issues/07-workspace-ui-ux-prototype.md): 100% 풀스크린 Testbed 월드 + 전면 플로팅 멀티윈도우(폴더 트리·탭·하단 자동 에러 드로어를 갖춘 VS Code형 메인 에디터 & Tear-off 보조창, 하단 마그네틱 스냅 플로팅 스코프), 읽기 전용 파형 스냅샷 커서, 상단 모드 오버레이 및 잠금(`🔒`) 슬롯 사전 노출로 확정([ADR-0005](../../../docs/adr/0005-fullscreen-testbed-floating-workbench-and-snapshot-cursor.md), [프로토타입](./assets/07-workspace-ui-prototype.html)).

- [1차 완결(AC EVSE) 상세 커리큘럼 및 스테이지·테크트리 구성](./issues/08-ac-evse-curriculum-and-tech-tree.md): 5개 챕터(20개 메인 스테이지 + 2개 선택 보너스 노드) 다이아몬드형 테크트리, Ch1 UART0 시리얼 모니터 직접 구현 해금, Ch3 진입 시 물리 핀 Seam 승계·Makefile SSOT 동시 전환, 동일 Seam 누적 Chapter Certification 및 2단계 State F 영구 폴트 래치 규칙으로 확정(State D 제외).
- [인게임 레퍼런스(데이터시트·규격서) 및 온보딩·힌트 전달 설계](./issues/09-in-game-reference-and-onboarding.md): 3대 탭 통합 Reference Manual(목차 사전 노출·순차 해금) 및 인터랙티브 32비트 비트필드·진단 딥링크, 1-1 원시 MMIO 후 1-3 읽기 전용 mcu.h(비트 마스크 직접 정의), 비파괴 추가 파일 배포·스포트라이트 온보딩, 무패널티 3단계 온디맨드 힌트(정답 C 코드 미제공)로 확정.
- [MVP 소프트웨어 아키텍처 모듈 경계 및 프로젝트 저장 포맷 설계](./issues/10-mvp-software-architecture-and-save-format.md): 순수 TS 코어 기반 2-Worker 격리(Build WASM / Lockstep Sim) 및 COOP/COEP 무의존 60Hz 피크 보존 스트리밍, LLD 커스텀 엔트리(-e __verify_main) Ch 1~2 검증·Verify 시점 회귀, 읽기 전용 오버레이 VFS·논리 리비전(mtimeSeq)·표준 .zip 내보내기 및 챕터 인증 자동 스냅샷·순차 업캐스터로 확정([ADR-0006](../../../docs/adr/0006-two-worker-deep-modules-and-overlay-vfs-persistence.md)).

## Not yet specified

<!-- 모든 의사결정 티켓이 해결되어 목적지(MVP 통합 기획·설계 스펙 전환 가능 상태)에 도달함 -->

## Out of scope

- **DC 급속 충전 및 상위 통신 프로토콜 (CAN, PLC, ISO 15118, OCPP 서버 백엔드)**: 1차 완결 범위를 IEC 61851-1 기반 AC 완속 충전기 펌웨어로 고정했으므로 후속 확장 영역으로 분리.
- **하드웨어 전자회로 직접 배선 퍼즐**: 저항·다이오드·릴레이 배선은 다루지 않으며 하드웨어는 시각적 테스트베드로 고정.
- **출시 후반부 상용 부가 요소 (도전과제, 리더보드, 클라우드 동기화, 다국어 현지화, 오디오 폴리싱)**: MVP 통합 기획·설계 스펙 범위 밖의 출시 폴리싱 항목으로 제외.
- **정적·동적 라이브러리 아카이브(`.a`/`.so`) 패키징 및 바이너리 블롭 링크**: [코어 게임플레이 루프 및 모듈 재사용·리팩토링 방식 결정](./issues/04-core-loop-and-module-reuse-mechanics.md)에서 입문자 인지 부하 절감 및 열린 `.h`/`.c` 분할 컴파일·링킹 집중을 위해 제외.
- **링커 스크립트(`.ld`) 직접 작성·편집**: [C 빌드 시스템 학습 메커니즘 및 단계별 도입 설계](./issues/06-c-build-learning-mechanics.md)에서 입문자 인지 부하 절감 및 전처리·분할 컴파일·링킹·Makefile 핵심 학습 집중을 위해 읽기 전용 Flash/RAM 메모리 맵 시각화까지만 포함하고 제외.
- **IEC 61851-1 State D(+3V 실내 환기 팬 제어)**: [1차 완결(AC EVSE) 상세 커리큘럼 및 스테이지·테크트리 구성](./issues/08-ac-evse-curriculum-and-tech-tree.md)에서 현대 리튬이온 EV 완속 충전 기준 실효성이 낮은 레거시 납축전지 환기 규격이므로 제외.
- **다중 프로필 세이브 슬롯 및 수동 체크포인트 관리**: [MVP 소프트웨어 아키텍처 모듈 경계 및 프로젝트 저장 포맷 설계](./issues/10-mvp-software-architecture-and-save-format.md)에서 단일 지속 코드베이스 몰입감 유지를 위해 자동 Chapter Certification 마일스톤 스냅샷 및 표준 .zip 내보내기로 대체하고 MVP 범위에서 제외.
