# 01 — CSS 토큰 일원화 · 색온도 통일 및 E1 다크 스크롤바 적용

**Spec:** [spec.md](../spec.md)

**What to build:** 기존 징크(Zinc) + 스틸블루 다크 테마 내부에 혼재된 Tailwind 네이비(`#0f172a`) 색상과 미정의 CSS 변수를 일원화하고, `color-scheme: dark` 및 `E1` 슬림 캡슐 다크 스크롤바·`tabular-nums`·버튼 마이크로 인터랙션을 적용해 워크벤치 전반의 시각적 일관성과 스크롤/드롭다운 품질을 확보한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] HTML 문서와 루트 스타일에 `color-scheme: dark`가 적용되어 네이티브 `<select>` 드롭다운 팝업이 다크 테마로 표시된다.
- [ ] 미정의 상태였던 CSS 변수(`--cc-chrome`, `--cc-text-muted`, `--cc-text-primary`, `--cc-hover`, `--cc-border-strong`, `--cc-radius-md`)가 `:root`에 정의되어 비활성 에디터 탭 글자색 대비와 메뉴/툴바 호버 배경이 정상 동작하며, 스타일시트 내 정의되지 않은 `--cc-*` 참조가 0건이다.
- [ ] `Debug Toolbar`, `Watch & MMIO`, `VerifyFeedbackCard`, `VerifyClearModal`, `Testbed` 아날로그/EVSE 프리셋, `BuildPipelineOverlay`, `SpotlightOverlay`, 심볼 호버 툴팁의 하드코딩된 네이비(`#0f172a` / `#1e293b`) 및 네온 스카이(`#38bdf8`) 색상이 기존 징크/스틸블루 토큰으로 일원화된다(PCB 솔더마스크 보드와 오실로스코프 파형 화면은 유지).
- [ ] `E1` 슬림 캡슐 다크 스크롤바(`8px` 폭/높이, 투명 트랙·코너, 둥근 반투명 썸, 호버/드래그 단계별 강조)가 모든 스크롤 영역에 일관 적용된다.
- [ ] 모노스페이스 폰트 폴백이 `JetBrains Mono` 토큰으로 통일되고, 클럭·사이클·전압(`mV`)·MMIO 16진수·상태바 수치에 `tabular-nums`가 적용되며, 주요 버튼·탭에 `120ms` 호버/눌림 피드백이 추가된다.
- [ ] CSS 토큰 무결성 정적 검증, 타입체크, 전체 단위 테스트가 통과한다.
