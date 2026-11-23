# 04 — 플로팅 Datasheet · 미션 브리핑 & 3단계 힌트

**Spec:** [spec.md](../spec.md)

**What to build:** `CurriculumRegistry` 기반 스테이지 `1-1. 비트와 LED` 현장 브리핑·미션 체크리스트, `[3. Tech Tree & Cert]` 전체 5챕터 테크트리 잠금(`🔒`) 개요, 무패널티 3단계 온디맨드 힌트, 그리고 플로팅 `Datasheet`(`Reference Manual` 3대 탭 목차, `1-1` 메모리 맵·`SYS`/`GPIO` 32비트 비트필드·C 비트 연산 가이드·키워드 검색)를 구현하고 빌드 진단 카드의 매뉴얼 딥링크 클릭 시 해당 섹션으로 즉시 이동시키는 수직 슬라이스.

**Blocked by:** 02-native-clang-build-and-diagnostics-drawer

**Status:** ready-for-agent

- [ ] `CurriculumRegistry`가 스테이지 `1-1. 비트와 LED`의 비파괴 스타터 파일(`src/main.c`), 미션 브리핑·체크리스트, 3단계 힌트(1단계: 관련 매뉴얼 섹션 지목, 2단계: 레지스터·비트 원리 힌트, 3단계: 의사코드 스케치 — 완성된 C 정답 코드 미제공), 전체 5챕터 다이아몬드 테크트리 메타데이터(`1-1` 활성, 이후 노드 `🔒` 잠금), `Reference Manual` 3대 탭 섹션 데이터를 선언형으로 제공한다.
- [ ] 플로팅 `Datasheet` 창(드래그·닫기·하단 런처 바 토글 및 위치 영속화)이 3대 탭(Virtual MCU Datasheet, IEC 61851-1 & Testbed Spec, C & Build Guide)과 전체 목차 트리를 표시하되 미해금 섹션은 `🔒` 잠금 처리하고, 해금 섹션 대상 키워드·레지스터명 즉시 검색을 지원한다.
- [ ] `Virtual MCU Datasheet` 탭에 `0x0800_0000`/`0x2000_0000`/`0x4000_0000` 메모리 맵과 `SYS`/`GPIO`(`DIR`, `OUT`, `IN`, `BSRR`) 31..0 32비트 비트필드 표(접근 속성 `R`/`W`/`RW`/`W1C`, 리셋 기본값, 핀 배정)가 표시되어 플레이어가 `mcu.h` 없이 원시 MMIO 포인터로 `1-1`을 작성할 수 있다.
- [ ] 빌드 진단 카드의 매뉴얼 딥링크 클릭 시 플로팅 `Datasheet` 창이 자동으로 열리며 해당 섹션으로 즉시 이동하고, 상단 `[3. Tech Tree & Cert]` 오버레이에서 전체 챕터 구조와 `1-1` 현재 상태를 확인할 수 있다.
