# 01 — Stage `0-1` 입문 커리큘럼, 검증 하네스 및 `1-1` 스타터 전환

**Spec:** [spec.md](../spec.md)

**What to build:**
Chapter 0 단일 입문 스테이지 `0-1`("0-1. 첫 LED 켜기")을 신규 플레이어 기본 시작점으로 추가하고, `0-1` 전용 초간단 `src/main.c` 스타터와 2개 Verification Scenario(`Pin 1 DIR 출력 설정 및 인접 비트 보존`, `Pin 1 STATUS_LED ON`)를 구현합니다. `0-1`을 `Verify` 통과해야 `1-1`이 해금되도록 테크 트리 의존성을 연결하되, 기존 `1-1` 이상 진행 중인 저장 워크스페이스는 잠기지 않도록 하위 호환을 보장하며, `0-1 → 1-1` 최초 진입 시 기존 `1-1` 스타터(4개 함수 뼈대)로 자동 전환되도록 E2E 구현합니다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

## Acceptance Criteria

- [ ] Chapter 0(`ch0`) 및 Stage `0-1`("0-1. 첫 LED 켜기")이 커리큘럼과 테크 트리 최상단에 등록되고, 신규 워크스페이스의 기본 시작 스테이지가 `0-1`으로 설정됩니다.
- [ ] `1-1` 노드의 선행 조건에 `0-1`이 포함되어 `0-1`을 `Verify` 통과해야 `1-1`이 해금됩니다. 단, 이미 `1-1` 이상을 진행 중이거나 클리어한 저장 워크스페이스는 잠기지 않고 기존 상태가 유지됩니다.
- [ ] Stage `0-1`의 `src/main.c` 스타터는 `GPIO_DIR`·`GPIO_OUT` 매크로와 `tutorial_turn_on_status_led()` 함수 뼈대를 제공하며, 플레이어가 Pin 1 방향/출력 2줄만 채워 빌드·실행할 수 있습니다.
- [ ] `VerificationRunner`가 Stage `0-1`의 2개 시나리오(Pin 1 `DIR` 출력 설정 및 인접 비트 보존, Pin 1 `STATUS_LED` ON)를 결정론적으로 채점하여 통과/실패를 판정합니다.
- [ ] `0-1` 클리어 후 `1-1`로 최초 진입할 때 `src/main.c`가 아직 `0-1` 튜토리얼 코드라면 `1-1` 스타터 템플릿(4개 함수 뼈대)으로 전환되며, 이미 `1-1` 이후 작성한 코드는 덮어쓰지 않습니다.
- [ ] `CurriculumRegistry`·`VerificationRunner`·테크 트리·전환 로직에 대한 TDD 단위/통합 테스트가 통과합니다.
