# 05 — 커리큘럼 오기 수정 · 보너스 해금 격리 · 브리핑 동적 퀵링크

**Spec:** [spec.md](../spec.md)

**What to build:** 커리큘럼·탐색기·매뉴얼의 오기 4건을 수정하고, 보너스 스테이지(`b1`, `b2`, `b3`) 및 FPU 옵션 해금이 선형 `rank` 비교로 누수되지 않도록 격리하며 `1-5` 개념 용어의 잠긴 매뉴얼 딥링크를 정합화한다. 또한 `MissionBriefingPanel` 하단의 데이터시트 퀵링크가 항상 `GPIO 데이터시트 바로가기`로 고정되지 않고 각 스테이지의 `defaultManualSectionId`에 맞게 동적으로 표시·이동하도록 개선한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] `ch2-cert` 힌트 3단계 파일명(`tim0_hal.h/c`, `cp_adc_sync.h/c`), `testbed-1-1` 제목, Ch 4 제목(`& Make` 제거), Explorer 잠긴 `Makefile` 라벨(`Ch 3 해금`) 오기가 모두 수정된다.
- [ ] `b1`/`b2`/`b3`를 클리어하거나 활성 진입하지 않고 `2-3`/`3-2`/`4-3`에 도달했을 때 보너스 전용 매뉴얼/FPU 해금이 선형 `rank`로 자동 누수되지 않는다.
- [ ] `1-5`에서 해금되는 `concept-soft-float`의 관련 매뉴얼 링크 클릭 시 잠긴 문서로 빠지지 않고 해금된 문서를 연다.
- [ ] `MissionBriefingPanel` 하단 퀵링크가 `1-4`(UART0), `1-5`(ADC0), `2-3`(TIM0), `4-2`(EXTI) 등 각 스테이지의 `defaultManualSectionId`에 맞는 라벨과 딥링크를 표시하며, `docs/ui-glossary.md`도 함께 갱신된다.
