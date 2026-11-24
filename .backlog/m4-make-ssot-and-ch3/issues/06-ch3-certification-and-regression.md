# 06 — Ch 3 Certification (3-4 CP·PP 연동 핸드셰이크) 및 비차단 회귀 통합

**Spec:** [spec.md](../spec.md)

**What to build:** `3-2`와 `3-3`이 모두 클리어되면 해금되는 `3-4. Ch 3 Certification — CP·PP 연동 핸드셰이크`(`ch3-cert`) 복합 물리 시나리오, 물리 핀 Seam 기반 Ch 3 비차단 회귀 배지 연동, 및 Ch 3 전체 골든 펌웨어 E2E 검증을 완성하는 수직 슬라이스.

**Blocked by:** 05-stage-3-2-cp-and-3-3-pp-protocols

**Status:** ready-for-agent

- [ ] `3-4` (`ch3-cert`)는 `3-2`와 `3-3`을 모두 통과한 뒤 해금되며(`b2` 제외), 단일 `Makefile` SSOT 코드베이스로 다양한 케이블 정격(`13A~63A`), EV 상태 전이(`A → B → C`), 스파이크 글리치, $D_1$ 다이오드 불량, 비규격/단선 PP 복합 시나리오를 동시 통과해야 클리어된다.
- [ ] Ch 3 진입 이후 비차단 회귀 추적기가 이전 Ch 3 스테이지(`3-1`, `3-2`, `3-3`)를 물리 핀 Seam으로 자동 재검증해 회귀 발생 시 비차단 경고 배지를 표시한다.
- [ ] `ch3-cert` 통과 시 Ch 4 첫 노드(`4-1`)가 해금 상태 전이 규칙에 맞게 연결된다.
- [ ] Vitest E2E 테스트에서 Ch 3 통합 골든 펌웨어(`Makefile` SSOT 빌드 → `3-1`~`3-4` + `ch3-cert` 통과) 및 리팩토링 회귀 시나리오가 검증된다.
