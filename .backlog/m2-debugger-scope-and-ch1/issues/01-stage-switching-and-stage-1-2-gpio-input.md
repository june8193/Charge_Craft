# 01 — 다중 스테이지 전환 인프라 및 스테이지 1-2(접점 읽기) E2E

**Spec:** [spec.md](../spec.md)

**What to build:** 플레이어가 `Tech Tree`에서 해금된 스테이지(`1-1` ↔ `1-2`)를 자유롭게 전환하고, `src/main.c`를 덮어쓰지 않은 채 브리핑의 **함수 스텁 복사 버튼**으로 새 함수 시그니처를 확인하며, `1-2. 접점 읽기(GPIO->IN Aux 폴링)`를 작성·`Verify`하여 클리어 및 다음 스테이지(`1-3`) 해금을 영속 저장할 수 있는 수직 슬라이스.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] `TechTree`에서 해금된 스테이지 클릭 시 활성 스테이지가 전환되어 해당 스테이지의 브리핑, 체크리스트, 3단계 온디맨드 힌트, `Reference Manual` 섹션이 갱신되며, 전환 시 플레이어의 `src/main.c` 및 기존 작성 코드는 절대 덮어쓰거나 수정하지 않는다.
- [ ] 각 스테이지 브리핑/체크리스트 UI에 해당 스테이지 규격 함수 스텁을 클립보드로 복사하는 **함수 스텁 복사 버튼**이 제공되고 동작한다.
- [ ] `BuildEngine`과 `VerificationRunner`가 활성 스테이지 ID별 C 검증 하네스(`1-1`, `1-2`)로 라우팅하여 `-e __verify_main` 링크·실행을 수행한다.
- [ ] 스테이지 `1-2`(`bool gpio_read_aux(void)`) 검증 시 `GPIO->IN` Pin 8(`CONTACTOR_AUX`)의 LOW/HIGH 토글 실시간 추적 여부를 판정하고, 실패 시 첫 실패 사이클에서 즉시 정지해 진단 카드와 `Datasheet` 딥링크를 표시하며, 통과 시 `1-2` 클리어 및 `1-3` 해금 상태를 `WorkspacePersistence`에 영속 저장한다.
- [ ] Vitest 통합 테스트에 `1-2` 골든/오답 C 펌웨어(`Aux` 핀 미반영, 잘못된 핀 비트 판독) E2E 검증과 스테이지 전환 시 `src/main.c` 비파괴 보존 테스트가 포함된다.
