# 03 — Testbed(B1) · 브리핑(C1) · 홈 화면(D2) 마감 및 UI 용어집 동기화

**Spec:** [spec.md](../spec.md)

**What to build:** `Testbed` 우측 사이드바(`340px`)의 2열 찌그러짐 해소 및 `B1` `2×2` LED/AUX 타일 배치, `MissionBriefingPanel` `C1` 중첩 테두리 다이어트, `HomeScreen` `D2` 좌측 정렬 구성(우측 오픈 여백)을 구현하고 `docs/ui-glossary.md`를 최신화한다.

**Blocked by:** 02-monochrome-svg-icons-and-hud-chrome

**Status:** ready-for-agent

- [ ] `Testbed` 우측 사이드바(`340px`)에서 4개 LED/AUX 표시부(`STATUS LED`, `FAULT LED`, `CONTACTOR COIL`, `AUX INPUT`)가 `B1` `2×2` 컴팩트 타일 그리드로 렌더링되며, 기존 `data-testid`·`data-on` 속성 및 Stage `0-1` 스포트라이트 타겟 연동이 유지된다.
- [ ] `Testbed`의 `CP/PP` 아날로그 전압 프리셋과 `EVSE` 결함 주입 패널이 `340px` 사이드바에서 반쪽 찌그러짐 없이 1열(`100%` 전체 폭) 카드로 배치된다.
- [ ] `MissionBriefingPanel`이 `C1` 스타일로 정돈되어 `미션 목표` 좌측 액센트 콜아웃은 유지하되 `제약 조건` 외곽 `1px` 박스, `미션 체크리스트` 항목별 `1px` 카드 테두리, 접힌 상태의 `1px dashed` 빈 힌트 안내 박스가 제거된다.
- [ ] `HomeScreen`이 `D2`(우측 오픈 여백) 구성으로 개편되어 기존 징크/스틸블루 다크 테마 위 좌측 정렬 열에 단색 볼트 SVG 배지·`CHARGE CRAFT` 타이틀·진행도 바와 `Chapter Certification` 배지를 포함한 `이어하기` 세이브 카드·2열 나란히 배치된 `새로 시작`/`종료` 버튼을 표시하고 우측 영역은 별도 패널 없이 여백으로 비워둔다(세이브 유무별 활성/비활성 및 초기화 확인 모달 동작 유지).
- [ ] 변경된 모든 UI 라벨·아이콘·배치가 `docs/ui-glossary.md`에 반영되고, `App` 홈 화면·`WorkbenchShell` 통합 테스트를 포함한 전체 단위 테스트와 타입체크가 통과한다.
