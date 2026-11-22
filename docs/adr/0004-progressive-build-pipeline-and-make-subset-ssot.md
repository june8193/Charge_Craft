# 단계적 빌드 파이프라인 UI와 경량 Makefile SSOT 전환 채택

Status: accepted

C 빌드 파이프라인은 4단계(자동 빌드 → 전처리/규격 헤더 → 시각적 **Build Pipeline** UI 및 읽기 전용 `Makefile` 미리보기 → `Makefile` 직접 편집 SSOT 전환)로 점진 도입한다. 실제 GNU Make 바이너리 대신 TypeScript 기반의 결정론적 **Make Subset Runner**를 두고, 컴파일러 플래그는 핵심 3종(`-I`, `-D`, `-Wall`)에 집중하며(`-O2`/`volatile` 함정은 선택적/후반 보너스로 분리), `.elf`는 읽기 전용 Flash/RAM 메모리 맵 시각화까지만 제공하고 `.ld` 링커 스크립트 편집은 제외한다. 또한 `.o`별 증분 빌드 상태(`Rebuilt`/`Cached`)를 시각화하고, Clang/LLD 원본 로그와 구조화된 진단 카드를 결합한 듀얼 뷰 에러 피드백을 제공한다.

## Considered Options

- **비주얼/선언형 빌드 설정 전용 (기각)**: 입문자의 문법 오입력은 줄일 수 있으나, 실무 C 프로젝트에서 필수적인 `Makefile` 의존성 규칙(`target: prereqs`)과 `.h` 누락에 의한 stale `.o` 문제를 직접 다루지 못한다.
- **초반부터 텍스트 Makefile 직접 작성 및 후반 UI-Makefile 완전 양방향 동기화 (기각)**: 레지스터와 C 문법 학습 초기에 `Tab` 규칙·패턴 변수까지 강제하면 인지 부하가 과도하며, 후반에 자유 편집 `Makefile`과 UI 설정을 실시간 양방향 동기화하면 커스텀 규칙 충돌이 발생한다.
- **실제 GNU Make WASM 포팅 및 링커 스크립트(`.ld`) 직접 편집 포함 (기각)**: GNU Make 서브셋 외의 셸 호출·외부 유틸리티 의존성이 웹 샌드박스와 맞지 않고, `.ld` 섹션 배치 문법은 AC EVSE 펌웨어 및 C 분할 컴파일·링킹 핵심 목표 대비 학습 ROI가 낮다.
- **단계적 UI→Makefile 단방향 SSOT 전환 + TS Make Subset Runner + 읽기 전용 메모리 맵 (채택)**: 초반 몰입을 해치지 않고 빌드 구조를 시각화한 뒤, 후반에 `Makefile`이 단일 진실의 원천(SSOT)을 넘겨받고 파이프라인 뷰는 실행 결과 인스펙터로 전환되어 충돌 없는 학습 곡선을 만든다.

## Consequences

- `Make Subset Runner`는 변수(`=`, `:=`, `+=`, `$(VAR)`), 명시적/패턴 규칙(`%.o: %.c`), 자동 변수(`$@`, `$<`, `$^`), `.PHONY`를 파싱하고 AST/의존성 그래프를 UI 파이프라인 뷰에 공급해 `Rebuilt`/`Cached`, `.o` 심볼(`T`/`U`/`t`), `.elf` 섹션 점유율(`.text`/`.rodata`/`.data`/`.bss`)을 일관되게 렌더링해야 한다.
- 진단 파서는 Clang/LLD 원본 출력을 파싱해 실패 단계(전처리/컴파일/링크) 배지·파일:줄 점프·매뉴얼 링크를 매핑해야 하며, `Makefile` 에디터는 `Tab` 문자 시각화 및 공백 오입력 시 원클릭 Quick Fix를 제공해야 한다.
