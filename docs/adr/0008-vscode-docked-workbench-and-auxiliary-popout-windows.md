# VS Code 도킹 워크벤치 레이아웃 및 Electron 보조 창(Pop-out) 전환

Status: accepted (supersedes [ADR-0005](./0005-fullscreen-testbed-floating-workbench-and-snapshot-cursor.md))

`Charge Craft`의 `Lab & Code` 작업 공간을 [ADR-0005](./0005-fullscreen-testbed-floating-workbench-and-snapshot-cursor.md)의 풀스크린 `Testbed` 위 인앱 플로팅 멀티윈도우 구조에서 **100% VS Code 스타일 도킹 워크벤치(`DockedWorkbenchLayout`, `schemaVersion: 2`) + Electron 보조 창(Pop-out)** 구조로 전환한다. 단, ADR-0005의 **경량 이벤트 링버퍼 기반 읽기 전용 `Snapshot Cursor`** 결정은 그대로 보존한다.

## Considered Options

- **인앱 플로팅 창 + 3방향 마그네틱 스냅 + 하단 런처 바 유지 (폐기)**: 코드 편집, `Testbed` 조작, `Stage Briefing` 확인, `Reference Manual` 열람, `Oscilloscope` 파형 관찰을 동시에 수행할 때 창이 서로를 가려 수동 배치·스냅·최소화/복원 부담이 크고, 인앱 창이 Electron 메인 창 경계 안에 갇혀 다중 모니터 확장이 불가능했다.
- **단일 창 고정 도킹만 제공 (기각)**: 창 겹침은 해소되나 다중 모니터 환경에서 에디터 탭이나 `Oscilloscope`를 별도 창으로 넓게 분리해 관찰하는 워크플로를 지원하지 못한다.
- **100% VS Code 도킹 워크벤치 + Electron 보조 창(Pop-out) + 읽기 전용 `Snapshot Cursor` 보존 (채택)**:
  - 좌측 **Activity Bar** + 리사이즈/접기 가능한 **왼쪽 사이드바**(`Explorer`, `Briefing` 단독 배치, `Docs & Help` 4탭 필터·통합 검색·목차 TOC),
  - 중앙 **다중 탭 2패인 에디터(`PaneWorkspace`)**(좌·우 분할, 탭 DnD 순서 변경/패인 이동, `Docs & Help` 본문 전용 에디터 탭 열람),
  - 하단 **통합 패널(`DiagnosticsDrawer`)**(`Oscilloscope`, `Diag`, `Watch & MMIO`, `Raw Log`, `.i Preview`, `UART0` 및 `Oscilloscope` + `Watch & MMIO` 좌·우 분할),
  - 우측 **100% `Testbed` 전용 사이드바**(리사이즈 및 접기 시 우측 끝 세로 `Testbed` edge 탭으로 축소),
  - 상단 **Top HUD**(모드 전환, 인증/회귀 배지, 좌/하/우 패널 토글) 및 하단 **Status Bar**(스테이지, MCU 상태, 진단 카운트, Flash/SRAM 사용량)로 단일 창 내 창 겹침을 완전히 제거한다.
  - 에디터 탭(`file`/`doc`) 및 `Oscilloscope`는 버튼·컨텍스트 메뉴·창 밖 드래그 아웃을 통해 별도 **Electron 보조 창(`AuxiliaryWindowView`)**으로 분리할 수 있다.

## Consequences

- **단일 소유권 및 실시간 IPC 동기화**: 워크스페이스 VFS, `SimulationSession`, 영속화 저장소의 소유권은 메인 창이 단일 보유한다. 보조 창은 `AuxiliaryWindowManager`를 통해 생성·포커스(중복 분리 방지)·자동 복귀(보조 창 닫힘 또는 메인 창 종료 시 일괄 정리)되며, 코드 변경·브레이크포인트·실행 줄·시뮬레이션 스냅샷/파형 프레임·`Snapshot Cursor` 상태를 IPC로 실시간 동기화한다.
- **레거시 제거 및 세이브 호환 마이그레이션**: 인앱 플로팅 창 프레임(`FloatingWindowFrame`), 8방향 리사이즈 핸들(`ResizeHandles`), 드래그/리사이즈 훅(`useWindowDrag`, `useWindowResize`), 하단 런처 바 및 플로팅 전용 CSS를 제거했다. 구형 V1 플로팅 레이아웃 세이브 파일은 `WorkspacePersistence` 로드 시 플레이어 코드·스테이지 진행도·마일스톤 스냅샷·빌드 설정을 100% 보존한 채 `DockedWorkbenchLayout` 기본값으로 자동 마이그레이션한다.
- **`Snapshot Cursor` 보존**: Web Worker 시뮬레이터의 경량 이벤트 링버퍼 기반 읽기 전용 `Snapshot Cursor` 아키텍처는 그대로 유지되며, 도킹 하단 분할(`Oscilloscope` + `Watch & MMIO`) 및 보조 창 `Oscilloscope`와 연동된다.
