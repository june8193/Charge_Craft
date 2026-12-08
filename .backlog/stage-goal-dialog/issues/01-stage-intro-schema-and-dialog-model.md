# 01 — StageDefinition 인트로 계약 및 StageGoalDialog 모델·컴포넌트 구현

**Spec:** [spec.md](../spec.md)

**What to build:** `StageDefinition`에 전용 `intro`(`headline`, `oneLiner`, `bullets`, `goal`) 데이터 계약을 추가하고 대표 스테이지(`1-1`, `ch1-cert`) 인트로 데이터를 작성한다. `StageGoalDialog` 순수 상태/뷰모델(`0-1` 제외 판정, 일반/보너스/인증/클리어 배지 및 CTA 라벨 계산, 열림/닫힘 전이)과 중앙 모달 컴포넌트(단일 CTA 버튼, `×`/백드롭/`Esc` 닫기, Charge Craft 다크 테마 스타일링)를 TDD로 구현한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] `StageDefinition`에 선택적 `intro` 타입(`headline`, `oneLiner`, `bullets`, `goal`)을 정의하고 대표 스테이지(`1-1`, `ch1-cert`) 인트로 데이터를 반영한다.
- [ ] 순수 상태/뷰모델이 `0-1` 진입 시 다이얼로그를 열지 않고, `1-1` 이상 진입 시 열림 상태로 전이하는 것을 단위 테스트로 검증한다.
- [ ] 일반(`Stage {id} · CH {N}`), 보너스(`Stage {id} · BONUS`), 인증(`Stage {id} · CERT`), 클리어 재진입(`CLEARED` 배지 + `확인` 버튼) 배지·버튼 라벨 분기를 검증한다.
- [ ] 모달 컴포넌트가 단일 하단 버튼(`미션 시작하기 →` / `확인`), `×` 버튼, 백드롭 클릭, `Escape` 키로 닫히는지 DOM 테스트로 검증한다.
