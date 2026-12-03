# 02 — VS Code 도킹 셸 및 좌·우 사이드바·상태바 구축

**Spec:** [spec.md](../spec.md)

**What to build:** `WorkbenchShell`의 풀스크린 배경 + 플로팅 창 구조를 제거하고, 상단 HUD(모드 전환 + 좌/하/우 패널 토글 버튼), 좌측 액티비티 바(`Explorer` / `Briefing` / `Docs & Help`), 너비 조절·접기 가능한 왼쪽 사이드바(`Explorer` VFS 트리 및 `Briefing` 단독 배치), Testbed 전용 100% 오른쪽 사이드바(너비 조절 및 접힘 시 세로 edge 탭), 하단 상태바(`Status Bar`)를 갖춘 VS Code 도킹 셸을 구축한다.

**Blocked by:** 01-docked-layout-state-and-persistence

**Status:** ready-for-agent

- [ ] 상단 HUD에 기존 3개 모드 전환·인증/회귀 배지가 유지되고 좌/하/우 패널 표시 토글 버튼이 동작한다.
- [ ] 좌측 액티비티 바에서 `Explorer`, `Briefing`, `Docs & Help`를 전환할 수 있으며, 활성 아이콘 재클릭 시 왼쪽 사이드바가 접히고 다시 클릭하면 펼쳐진다.
- [ ] `Stage Briefing`은 왼쪽 사이드바 `Briefing` 뷰에만 단독 배치되며 목표·제약·체크리스트·함수 스텁 복사·개별 힌트 토글이 정상 동작한다.
- [ ] `Testbed`가 오른쪽 사이드바 100%를 차지하며(헤더/클럭, 실행 컨트롤, LED/IO 카드, 전압 프리셋, Ch 4 결함 주입), 오른쪽 사이드바를 접으면 우측 끝 세로 edge 탭이 표시되어 클릭 시 복원된다.
- [ ] 좌·우 사이드바 경계 드래그 리사이즈 및 더블클릭 기본 너비 복원이 동작하며, 하단 상태바에 스테이지·MCU 상태·진단 수·Flash/SRAM 사용량이 표시된다.
- [ ] 기존 `BuildPipelineOverlay`와 `TechTreeOverlay` 모드 전환이 도킹 셸과 충돌 없이 동작하며, `WorkbenchShell` + `createInMemoryWorkspaceBridge` 심으로 통합 검증이 통과한다.
