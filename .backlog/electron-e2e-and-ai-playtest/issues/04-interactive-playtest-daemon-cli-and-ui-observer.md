# 04 — 인터랙티브 플레이테스트 데몬·CLI 및 가시 UI 관측기 구축

**Spec:** [spec.md](../spec.md)

**What to build:** CodeMirror 뷰포트 가상화 환경에서도 전체 편집 버퍼를 누락 없이 읽고 내부 정답 노출 없이 오직 플레이어 가시 UI 텍스트·상태·레이아웃 이상 경고만 추출하는 관측기와, 격리된 Electron 앱(신규 `0-1` 또는 `--seed-stage` 진입, 기본 백그라운드 / `--headed` 관전)을 띄워 초경량 CLI 명령(`start`, `observe`, `click`, `hover`, `press`, `drag`, `edit`, `stop`)으로 실제 포인터·키보드 조작 및 순번 PNG 스크린샷 캡처를 수행하는 로컬 플레이테스트 데몬·CLI를 구축한다.

**Blocked by:** `01-prefactor-golden-stage-seed-builder`, `02-electron-runtime-isolation-and-smoke-harness`

**Status:** ready-for-agent

- [ ] CodeMirror 호스트 컨테이너의 비시각적 뷰 참조를 통해 뷰포트 밖으로 스크롤된 긴 소스 파일도 전체 텍스트가 잘림 없이 관측되며, 시각적 UI·라벨 변경은 발생하지 않는다.
- [ ] `observe` 관측기가 내부 커리큘럼 정답·채점 데이터 접근 없이 현재 화면(`home`/`workbench`), 열린 모달/스포트라이트 본문, 사이드바(`Explorer`, 미션 브리핑, `Docs & Help`) 가시 텍스트, 활성 에디터 탭·코드·진단, `TestbedStage` 상태 및 `VerifyFeedbackCard`, 하단 패널 출력과 함께 레이아웃 이상 경고(뷰포트 잘림, `0x0` 크기, 스포트라이트 컷아웃 좌표 불일치)를 구조화된 JSON으로 반환하며 이에 대한 단위 테스트가 통과한다.
- [ ] 로컬 루프백 HTTP 제어 데몬과 경량 Node CLI 스크립트(`playtest`)가 `start`(`--seed-stage`, `--headed` 옵션 포함), `observe`, `click`, `hover`, `press`, `drag`, `edit`, `stop` 서브커맨드를 지원하고, 매 조작마다 `.playtest/` 세션 폴더에 순번 PNG 스크린샷을 자동 기록한다.
- [ ] `click` 및 `edit` 명령이 백엔드 우회 없이 실제 Playwright UI 포인터·입력 액션을 수행하여, 닫히지 않은 모달이나 오버레이가 타겟 요소를 가리고 있을 때 실제 플레이어와 동일하게 포인터 인터셉트 실패를 보고하는지 E2E 테스트로 검증된다.
