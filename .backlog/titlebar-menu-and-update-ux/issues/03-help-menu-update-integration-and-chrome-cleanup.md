# 03 — Help 메뉴 업데이트 연동, HUD/상태바 정리 및 UI 용어 사전 갱신

**Spec:** [spec.md](../spec.md)

**What to build:** `TitleBar`의 `Help` 메뉴에 상태 연동 `업데이트 확인…` 항목을 연결하고(백그라운드 진행 중 비활성화 + 라벨 변경, `downloaded` 시 배너 재열기, 수동 클릭 시 배너 즉시 표시), 상단 HUD의 기존 `↻ 업데이트 확인` 버튼과 하단 상태바의 `vX.Y.Z` 버전 표시를 제거한 뒤 하단 상태바 우측에 백그라운드 업데이트 진행 인디케이터를 표시하며, UI 용어 사전(`docs/ui-glossary.md`)을 최신화한다.

**Blocked by:** 01-custom-titlebar-chrome-and-app-ipc, 02-auto-update-service-non-silent-install-and-promotion

**Status:** ready-for-agent

- [ ] `Help > 업데이트 확인…` 메뉴 항목이 업데이트 상태에 따라 `checking`(`업데이트 확인 중…`, 비활성), `available`(`업데이트 다운로드 준비 중…`, 비활성), `downloading`(`업데이트 다운로드 중… (N%)`, 비활성), `downloaded`(`업데이트 설치 준비됨 (배너 열기)`, 활성), 그 외(`업데이트 확인…`, 활성)로 동적 표시된다.
- [ ] `Help > 업데이트 확인…` 클릭 시 `UpdateBanner`가 즉시 열려 확인·다운로드 진행률(`N%`)을 표시하고, `downloaded` 상태에서 배너가 닫혀 있을 때 클릭하면 배너가 다시 열린다.
- [ ] 상단 HUD 바에서 기존 `↻ 업데이트 확인` 버튼 및 `Update` 배지가 제거된다.
- [ ] 하단 `StatusBar`에서 우측 `vX.Y.Z` 버전 표시가 제거되고, `source === 'auto'`이면서 `checking` / `available` / `downloading`일 때 우측 끝에 진행 인디케이터가 표시된다.
- [ ] UI 용어 사전(`docs/ui-glossary.md`)이 커스텀 타이틀바/메뉴바, 상단 HUD 변경, 하단 상태바 인디케이터 및 버전 제거를 반영하도록 최신화된다.
- [ ] `npm run typecheck`, `npm test`, `npm run electron:build` 및 관련 통합 테스트가 모두 통과한다.
