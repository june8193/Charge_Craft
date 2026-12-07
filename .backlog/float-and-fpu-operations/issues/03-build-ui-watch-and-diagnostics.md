# 03 — 빌드 파이프라인 FPU 플래그/심볼 배지, 실수 워치 및 `-Wdouble-promotion` 진단

**Spec:** [spec.md](../spec.md)

**What to build:** 빌드 설정·`Makefile` 파서·증분 빌드 캐시가 `-march=rv32im`/`-march=rv32imf` 및 `-Wdouble-promotion`을 일관되게 처리하도록 확장하고, `Build Pipeline` 오버레이(플래그 토글 및 `.o` Soft-Float 심볼 배지), `-Wdouble-promotion` 한국어 진단 해설, `Watch & MMIO` 전역변수 `float`/`double` 포맷 보기를 구현하며 `docs/ui-glossary.md`를 최신화합니다.

**Blocked by:** `02-rv32f-hardware-fpu-and-isr-context`

**Status:** ready-for-agent

- [ ] 빌드 설정 모델과 자동 생성 `Makefile`, 그리고 `Makefile` 서브셋 러너의 플래그 추출·증분 캐시 판정이 `-march=rv32im` ↔ `-march=rv32imf` 전환과 `-Wdouble-promotion` 플래그를 완전히 지원하며, `Makefile`에서 `-march`나 경고 플래그 변경 시 기존 `.o` 타겟이 `Cached`가 아닌 `Rebuilt`로 재컴파일된다.
- [ ] 스테이지 `2-2`부터 해금되는 `Build Pipeline` 오버레이의 컴파일러 플래그 카드에 단정밀도 HW FPU(`-march=rv32imf`) 및 `-Wdouble-promotion` 체크박스가 제공되고(Ch 3+ `Makefile` SSOT 구간에서는 `Makefile`에 선언된 플래그 상태를 읽기 전용으로 정확히 반영), `.o` 심볼 테이블 인스펙터에서 Soft-Float 런타임 헬퍼 심볼(`__mulsf3`, `__muldf3` 등)에 시각적 `Soft-Float` 배지가 표시된다.
- [ ] 진단 파서가 Clang의 `-Wdouble-promotion` 경고와 미정의 실수 런타임 심볼 패턴을 인식하여 단정밀도 FPU에서의 `double` 암묵적 승격 원인 및 `f` 접미사 해결책을 한국어로 해설하고 관련 매뉴얼 섹션 ID로 연결한다.
- [ ] 시뮬레이션 세션과 `Watch & MMIO` 전역변수 워치가 4바이트 스칼라 변수에 `float` 포맷 순환(`uint -> int -> hex -> float`), 8바이트 스칼라 변수에 `double` 포맷 순환(`uint -> int -> hex -> double`)을 제공하여 일시정지 및 스냅샷 커서 시점의 IEEE-754 실수 값을 정확히 표시한다.
- [ ] 새로 추가·변경된 `Build Pipeline` 및 `Watch & MMIO` 화면 라벨과 상태가 UI 용어 사전(`docs/ui-glossary.md`)에 최신화된다.
