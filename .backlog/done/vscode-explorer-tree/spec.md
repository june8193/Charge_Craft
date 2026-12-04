# Spec: VS Code 스타일 좌측 사이드바 폴더트리 (ExplorerSidebar)

## Problem Statement (문제 정의)

현재 왼쪽 사이드바의 파일 탐색기(`ExplorerSidebar`)는 `include/`·`src/` 2개 그룹만 고정 나열하고 있으며, 다음과 같은 문제로 인해 VS Code 도킹 워크벤치(ADR-0008)의 사용성과 괴리가 크다:

- 폴더 접기/펼치기, 중첩 하위 폴더 생성·탐색, 수직 인덴트 가이드, 폴더·파일 확장자 아이콘이 없어 계층 구조가 한눈에 들어오지 않는다.
- 파일 행마다 파일명 대신 전체 경로(`src/main.c`, `include/hal_led.h`)가 테두리가 있는 버튼 형태로 나열되어 시각적으로 답답하고 탐색기 행 밀도가 낮다.
- 폴더 단위 생성·이름변경·삭제·드래그 앤 드롭 이동, 우클릭 컨텍스트 메뉴, 키보드 탐색, 미저장(`●`) 및 진단 에러/경고 배지가 부족해 실제 IDE 탐색기처럼 직관적으로 작업하기 어렵다.

## Solution (해결 방안)

`ExplorerSidebar`를 순수 VS Code Explorer 스타일의 중첩 폴더 트리로 전면 개편한다:

- **VS Code 레이아웃 & 시각 계층**: 접기/펼치기 가능한 워크스페이스 섹션 헤더(`CHARGE_CRAFT`)와 상단 툴바 아이콘(`New File`, `New Folder`, `Collapse All`)을 제공하고, 1단계씩 펼치는 일반 중첩 트리, depth별 수직 인덴트 가이드, 셰브론(`▾`/`▸`), 폴더/확장자 SVG 아이콘, 파일명(basename)만 표시하는 플랫 전체 폭 행을 적용한다.
- **폴더·파일 CRUD & 안전장치**: `src/`·`include/` 하위에 새 파일(`.c`/`.h`) 및 새 폴더(세션 UI 상태로 빈 폴더 유지, 파일 추가 시 영속화)를 인라인 입력으로 생성하며, 사용자 생성 하위 폴더의 이름변경·삭제 시 내부 파일·빌드 설정(`BuildConfig`)·열린 에디터 탭(`DockedWorkbenchLayout`)을 일괄 동기화한다. 보호 대상(`src`, `include`, `src/main.c`, `Makefile`)은 변경·삭제·이동을 차단하고, 삭제 시 커스텀 확인 모달을 띄운다.
- **순수 VS Code 상호작용 & 상태 시각화**: 행 호버 액션 아이콘 없이 상단 툴바, 우클릭 컨텍스트 메뉴(`New File`, `New Folder`, `Rename`, `Delete`, `Copy Path`), 키보드 탐색(`↑`/`↓`/`←`/`→`/`Enter`/`F2`/`Delete`/`Escape`), 드래그 앤 드롭 파일·폴더 이동, 미저장(`●`) 및 진단 에러/경고 배지(상위 폴더 버블업)를 제공한다.

## User Stories (사용자 스토리)

1. As a Charge Craft 플레이어, I want 파일 탐색기에서 임의 깊이의 중첩 폴더를 1단계씩 접고 펼칠 수 있기를, so that 펌웨어 모듈 파일이 늘어나도 구조를 깔끔하게 탐색할 수 있다.
2. As a Charge Craft 플레이어, I want 파일 행에 전체 경로 대신 파일명(basename)만 플랫하게 표시되고 폴더·확장자 아이콘과 수직 인덴트 가이드가 보이기를, so that 실제 VS Code 탐색기처럼 각 파일의 계층과 종류를 즉시 파악할 수 있다.
3. As a Charge Craft 플레이어, I want 워크스페이스 섹션 헤더(`CHARGE_CRAFT`)와 상단 툴바(`New File`, `New Folder`, `Collapse All`)를 사용하길, so that 한 번의 클릭으로 새 파일/폴더를 만들거나 열린 폴더를 모두 접을 수 있다.
4. As a Charge Craft 플레이어, I want 선택한 폴더 아래에 인라인 입력창으로 `.c`/`.h` 파일이나 새 하위 폴더를 생성하길, so that 빈 폴더를 먼저 만든 뒤 그 안에 모듈 파일을 추가할 수 있다.
5. As a Charge Craft 플레이어, I want 파일뿐만 아니라 사용자가 만든 하위 폴더도 인라인으로 이름을 변경하길, so that 하위 파일들과 빌드 설정, 열린 에디터 탭이 깨지지 않고 일괄 갱신된다.
6. As a Charge Craft 플레이어, I want 파일이나 사용자 하위 폴더를 삭제할 때 커스텀 확인 모달로 한 번 더 확인받고, 기본 폴더(`src`, `include`)와 핵심 파일(`src/main.c`, `Makefile`)은 보호되길, so that 실수로 중요 코드를 잃어버리지 않는다.
7. As a Charge Craft 플레이어, I want 행 위에 마우스를 올려도 복잡한 액션 버튼이 뜨지 않고 우클릭 컨텍스트 메뉴(`New File`, `New Folder`, `Rename`, `Delete`, `Copy Path`)로 조작하길, so that 탐색기 행이 정돈된 상태로 유지된다.
8. As a Charge Craft 플레이어, I want 탐색기 포커스 상태에서 방향키(`↑`/`↓`/`←`/`→`), `Enter`, `F2`, `Delete`, `Escape`로 트리를 탐색·편집하길, so that 마우스 없이도 빠르게 파일을 열고 관리할 수 있다.
9. As a Charge Craft 플레이어, I want 탐색기 행에서 미저장 파일(`●`)과 컴파일 에러/경고 개수(상위 폴더 버블업 포함)를 확인하길, so that 어느 폴더·파일을 수정하거나 빌드해야 하는지 즉시 알 수 있다.
10. As a Charge Craft 플레이어, I want 파일이나 사용자 하위 폴더를 다른 폴더로 드래그 앤 드롭해 이동하길, so that 프로젝트 구조를 손쉽게 재구성할 수 있다.

## Implementation Decisions (구현 결정사항)

- **트리 모델 및 정렬 규칙**:
  - 파일 경로 목록과 세션 빈 폴더 목록을 병합해 임의 깊이의 일반 트리(1단계씩 펼침, Compact Folders 미적용)를 구성한다.
  - 기본 프로젝트 폴더(`include`, `src`)는 내부 파일이 비어 있어도 항상 표시한다.
  - 동일 깊이에서는 폴더를 알파벳순으로 먼저 배치하고, 이어서 파일을 알파벳순으로 배치한다. 루트 레벨 `Makefile`(또는 Ch 4 이전 잠금 슬롯 `🔒 Makefile`)은 폴더 아래에 배치한다.
- **경로·폴더 규칙 및 보호 불변식**:
  - 새 파일(`.c`/`.h`)과 새 폴더 생성은 `src/`·`include/` 하위로 제한하며, 시스템 오버레이 경로(`system/` 등)는 차단한다.
  - 빈 사용자 하위 폴더는 세션 UI 상태로 유지하고, 해당 폴더 하위에 파일이 추가되면 워크스페이스 파일 목록을 통해 자동 영속화된다.
  - 보호 대상(`src`, `include`, `src/main.c`, `Makefile`)은 이름변경·삭제·드래그 이동을 차단한다.
- **하위 폴더 일괄 연산 계약**:
  - 사용자 생성 하위 폴더를 이름변경·이동·삭제할 때 하위 모든 파일 경로, 빌드 설정(`BuildConfig`), 열린 에디터 탭(`DockedWorkbenchLayout`)을 원자적으로 동기화한다.
  - 대상 경로 충돌이나 보호 파일이 포함된 연산은 거부하고 사용자에게 인라인 에러 피드백을 제공한다.
- **순수 VS Code 상호작용 및 삭제 확인**:
  - 행 호버 액션 아이콘은 배치하지 않으며, 상단 워크스페이스 섹션 헤더 툴바(`New File`, `New Folder`, `Collapse All`), 우클릭 컨텍스트 메뉴(`New File`, `New Folder`, `Rename`, `Delete`, `Copy Path`), 키보드 단축키(`↑`/`↓`/`←`/`→`/`Enter`/`F2`/`Delete`/`Escape`)로 조작한다.
  - 삭제 시 브라우저 기본 `confirm()` 대신 커스텀 확인 모달을 사용한다.
- **상태 배지 연동**:
  - `WorkbenchShell`이 관리하는 미저장 파일 집합(`dirtyPaths`)과 빌드 진단 목록(`diagnostics`)을 트리에 전달한다.
  - 파일 행에 미저장 `●` 및 에러/경고 색상·카운트 배지를 표시하고, 상위 폴더로 상태 점(dot)을 버블업한다(에러가 경고보다 우선).
- **테스트 및 문서 정합성**:
  - 기존 `data-testid` 계약(`explorer-sidebar`, `explorer-new-file-btn`, `explorer-file-<path>`)과의 호환성을 유지한다.
  - UI 컴포넌트·라벨·인터랙션 상태 변경 완료 시 프로젝트 UI 용어 사전을 최신화하며, ADR-0008(VS Code 도킹 워크벤치)을 준수한다.

## Testing Decisions (테스트 결정사항)

- **검증 기준**: 내부 구현 세부사항이 아닌 사용자 관점의 외부 관찰 동작(트리 렌더링, 접기/펼치기, 파일/폴더 CRUD, 빌드/탭 동기화, 컨텍스트 메뉴, 키보드 탐색, DnD, 상태 배지)을 검증한다.
- **사전 합의된 테스트 심 (Pre-agreed Test Seams)**:
  - **`WorkbenchShell` 통합 심** (인메모리 워크스페이스 브리지로 렌더링 후 사용자 이벤트로 탐색기·에디터·빌드·영속화 연동 검증):
    - Catches: 탐색기 ↔ 워크벤치 상태 ↔ `BuildConfig` ↔ `DockedWorkbenchLayout` ↔ 영속화 간 실제 연동 회귀 및 E2E 사용자 흐름.
    - Misses: 실제 Electron Chromium 엔진의 픽셀 단위 CSS 정렬, 인덴트 가이드 시각적 대비, OS 네이티브 클립보드 권한 정책.
  - **탐색기 트리 모델 순수 함수 심** (트리 빌드·정렬·진단 버블업·경로/폴더 검증·배치 경로 변환 공개 함수):
    - Catches: 임의 깊이 중첩 폴더 트리 구성, 폴더 우선 알파벳 정렬, 빈 폴더 병합, 진단 에러/경고 상위 폴더 버블업, 보호 경로 차단, 폴더 이름변경/이동/삭제 시 하위 파일 경로 일괄 변환 및 충돌 감지 엣지 케이스.
    - Misses: React 렌더링·포커스 이동·DOM 이벤트 처리(우클릭 좌표, 키보드 이벤트 전파, 드래그 오버 하이라이트).
- **참고할 기존 테스트 패턴(Prior art)**: 멀티파일 탐색기 CRUD 및 2패인 에디터 통합 테스트, 워크벤치 셸 테스트, 패인 워크스페이스 테스트.

## Out of Scope (범위 제외 사항)

- Compact Folders(단일 하위 폴더를 한 줄 `drivers/gpio`로 합치는 기능)
- 루트 레벨 자유 폴더 생성 및 VFS 파일 확장자/경로 규칙 완화
- 빈 폴더의 워크스페이스 세이브 파일 영구 저장
- 다중 선택(`Ctrl`/`Shift`-click) 및 다중 항목 일괄 조작
- 탐색기 내 파일명/내용 검색 및 트리 필터링

## Further Notes (기타 참고사항)

- 기존 멀티파일 탐색기 CRUD 통합 테스트는 인라인 생성·이름변경·삭제 확인 모달 등 개편된 순수 VS Code UX에 맞춰 함께 갱신한다.
