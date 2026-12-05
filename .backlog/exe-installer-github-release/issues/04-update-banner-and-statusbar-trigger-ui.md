# 04 — 상단 UpdateBanner, StatusBar 버전 트리거 UI 및 용어 사전 동기화

**Spec:** [spec.md](../spec.md)

**What to build:** 메인 `WorkbenchShell` 상단 HUD 바 아래 슬림 `UpdateBanner`와 하단 `StatusBar` 우측 현재 버전(`vX.Y.Z`) 클릭형 수동 확인 버튼(안 A)을 구현하고, 재시작 설치 시 미저장 파일(`dirtyPaths`) 확인 절차 및 `docs/ui-glossary.md` 최신화를 완료한다.

**Blocked by:** 03-auto-update-service-and-ipc-contract

**Status:** ready-for-agent

- [ ] TDD로 `UpdateBanner` 컴포넌트를 구현한다(자동 확인 시 `downloaded` 상태에만 표시, 수동 확인 시 `checking`·`downloading` 진행률 바·`downloaded` + `지금 재시작하여 설치`/`나중에`·`up-to-date`·`error` + `다시 시도`·`unsupported`·닫기 지원).
- [ ] `StatusBar` 우측에 현재 버전(`vX.Y.Z`) 클릭형 수동 업데이트 확인 버튼을 배치하고, `checking` 중 스피너 및 `downloaded` 상태 `Update` 배지를 표시한다.
- [ ] `WorkbenchShell`에서 업데이트 브리지 이벤트를 구독하고, `지금 재시작하여 설치` 클릭 시 `dirtyPaths`가 있으면 사용자 확인을 거친 뒤 설치를 진행하며, 보조 창(`AuxiliaryWindowView`)에는 `UpdateBanner`를 표시하지 않는다.
- [ ] `docs/ui-glossary.md`에 `UpdateBanner` 및 `StatusBar` 버전 업데이트 버튼 용어를 반영하고 `typecheck` 및 UI 통합 테스트를 통과시킨다.
