# 01 — Ch 1 누적 회귀 오경보 해소

**Spec:** [spec.md](../spec.md)

**What to build:** 스테이지 `1-4` 이후 `#include <mcu.h>`를 포함한 코드로 `1-4` ~ `ch1-cert`를 Verify 통과할 때, 선행 `1-1` ~ `1-3` 누적 회귀 재검사가 Build 1단계/2단계 헤더 불일치로 실패하지 않고 정상 통과하여 `Ch 1 Certified` 배지와 모순되는 영구 회귀 경고가 사라지도록 만든다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] `1-4`, `1-5`, `ch1-cert`에서 `<mcu.h>`를 포함한 정상 펌웨어로 Verify 실행 시 `1-1`, `1-2`, `1-3` 누적 회귀 재검사가 오류 없이 통과한다.
- [ ] `ch1-cert` 통과 시 `VerifyClearModal`, `VerifyRegressionBanner`, `Top HUD` 어디에도 `회귀 경고: 1-1, 1-2, 1-3`이 노출되지 않는다.
- [ ] 실제 `1-2`/`1-3` 기능 회귀(예: GPIO 인접 비트 훼손, AUX 핀 판독 오류)를 주입했을 때는 여전히 정상적으로 `needs_reverify` 회귀 경고를 감지한다.
- [ ] 관련 단위/통합 테스트(`WorkspaceCampaignSession`, `VerificationRunner`)가 추가되고 전체 테스트가 통과한다.
