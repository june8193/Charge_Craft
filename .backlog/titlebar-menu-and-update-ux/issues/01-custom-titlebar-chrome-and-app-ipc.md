# 01 — 커스텀 32px 타이틀바 크롬 및 앱 메뉴 IPC 구축

**Spec:** [spec.md](../spec.md)

**What to build:** 메인 창과 보조 창에 `titleBarStyle: 'hidden'` + 32px `titleBarOverlay` 창 크롬을 적용하고, 드래그 가능한 32px `TitleBar` 컴포넌트(좌측 `File`/`Help` 드롭다운 메뉴바, 중앙 `Charge Craft vX.Y.Z` 타이틀, 키보드 탐색, `disabled` 항목 지원) 및 `APP_QUIT` / `APP_SHOW_VERSION` IPC를 구현해 메인 창(`File > 종료`, `Help > Docs & Help`, `Help > 버전 정보`)과 보조 창(메뉴 없는 타이틀바)에서 엔드투엔드로 동작하게 만든다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] 메인 창과 보조 창 옵션에 `titleBarStyle: 'hidden'`, Windows `titleBarOverlay`(`height: 32`, 다크 테마 색상), macOS `trafficLightPosition`이 적용되고 기존 단축키/줌/전체화면 정책이 유지된다.
- [ ] `APP_QUIT`(앱 종료) 및 `APP_SHOW_VERSION`(앱·Electron·Chromium·Node 버전 정보 다이얼로그) IPC 채널·핸들러·preload 브리지가 추가된다.
- [ ] `TitleBar` 컴포넌트가 32px 드래그 영역, 좌측 드롭다운 메뉴(`File`, `Help`), 중앙 타이틀, `disabled` 메뉴 항목 차단, 마우스 호버 전환, 외부 클릭/`Escape`/창 블러 닫힘, 키보드 탐색(`ArrowLeft`/`ArrowRight`/`ArrowUp`/`ArrowDown`/`Enter`/`Space`)을 지원한다.
- [ ] 메인 창 최상단에 `File`(`종료`) / `Help`(`Docs & Help`, `버전 정보`) 메뉴가 포함된 `TitleBar`가 렌더링되고, 보조 창 최상단에는 메뉴 없는 `TitleBar`가 렌더링된다.
- [ ] 창 크롬, IPC 계약, `TitleBar` 상호작용에 대한 단위·컴포넌트 테스트가 TDD로 작성되고 통과한다.
