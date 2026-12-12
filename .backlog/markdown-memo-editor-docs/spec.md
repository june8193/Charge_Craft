# Spec: 인게임 docs 마크다운 메모 및 Mermaid 위지윅 에디터

## Problem Statement (문제 정의)

플레이어가 가상 MCU(Virtual MCU) 제어 로직이나 EVSE 펌웨어 모듈(Firmware Module)을 C 코드로 작성하기 전에 설계 아이디어, 상태 머신 흐름, 핀 배정 메모, Mermaid 다이어그램을 인게임 워크벤치 안에서 정리하고 싶어 해도 현재 탐색기와 경로 검증이 `src/`·`include/`의 `.c`/`.h` 파일만 허용하며 에디터 또한 코드 전용으로 동작한다. 이로 인해 인게임에서 마크다운 문서를 작성하거나 다이어그램을 시각적으로 확인하며 코드를 병행 설계할 수 없다.

## Solution (해결 방안)

탐색기 루트에 기본 보호 폴더 `docs`와 초기 시드 문서 `docs/memo.md`를 제공하고, `.md` 문서 전용 `위지윅`(기본) + `Raw` 2모드 마크다운 에디터와 인라인 Mermaid 다이어그램 블록(소스 토글 편집, 줌/팬/높이 조절, 문법 오류 안내)을 Charge Craft 다크 테마로 통합한다. 또한 전체 검색(`Ctrl+Shift+F`), 2패인 분할, 보조 창 분리(`↗ 새 창으로 분리`) 실시간 동기화, 챕터 인증(Chapter Certification) 마일스톤 스냅샷 복원 시 `docs/` 메모 보존까지 일관되게 지원한다.

## User Stories (사용자 스토리)

1. As a 플레이어, I want 새 세이브를 시작하거나 기존 세이브를 불러올 때 탐색기 루트에 `docs` 폴더와 초기 `docs/memo.md`가 자동으로 준비되어 있기를, so that 별도 설정 없이 바로 설계 메모와 Mermaid 다이어그램 예시를 열어볼 수 있다.
2. As a 플레이어, I want `docs/` 하위에서 `.md` 파일과 임의 깊이의 하위 폴더를 자유롭게 생성·이름변경·삭제·드래그 이동할 수 있기를, so that 챕터별·모듈별로 설계 문서를 체계적으로 정리할 수 있다(단, `docs` 루트 폴더 자체는 보호되고 `src/`·`include/`와 교차 이동은 차단된다).
3. As a 플레이어, I want `.md` 파일을 열었을 때 기본 `위지윅` 모드로 서식 툴바(제목 H1~H3, 굵게, 기울임, 인라인 코드, 코드 블록, 글머리/번호/체크리스트, 인용, 표 삽입 및 행/열 편집)를 사용해 문서를 작성할 수 있기를, so that 마크다운 문법을 외우지 않고도 직관적으로 설계 노트를 편집할 수 있다.
4. As a 플레이어, I want 필요할 때 상단 모드 전환 바에서 `위지윅`과 `Raw`(마크다운 구문 강조, C 진단·브레이크포인트 비활성화) 모드를 자유롭게 오갈 수 있기를, so that 서식 편집과 원문 마크다운 직접 편집을 손실 없이 병행할 수 있다.
5. As a 플레이어, I want 툴바의 `Mermaid 삽입` 또는 `mermaid` 코드 블록을 통해 위지윅 본문 안에서 다크 테마 Mermaid 다이어그램을 실시간으로 보고, `코드 편집`/`코드 숨기기` 토글, 줌/팬/높이 조절, 문법 오류 시 직전 유효 SVG 유지 및 오류 배너를 확인할 수 있기를, so that 펌웨어 구현 전 상태 머신과 신호 흐름을 시각적으로 검증할 수 있다.
6. As a 플레이어, I want 2패인 분할이나 보조 창 분리(`↗ 새 창으로 분리`)로 `docs/memo.md`와 `src/main.c`를 나란히 띄워 편집하고 메인 창과 실시간 동기화할 수 있기를, so that 설계 다이어그램을 보면서 동시에 C 코드를 작성할 수 있다.
7. As a 플레이어, I want 전체 파일 검색(`Ctrl+Shift+F`)에서 `docs/` 내 마크다운 메모 내용도 검색되고 매치를 클릭하면 해당 파일의 줄·열로 이동할 수 있기를, so that 코드와 설계 메모를 한 번에 찾아 탐색할 수 있다.
8. As a 플레이어, I want 챕터 인증 마일스톤 스냅샷의 `전체 파일 복원`을 실행하더라도 `docs/` 메모가 덮어쓰이거나 유실되지 않고, `docs/*.md` 파일이 빌드 파이프라인(Build Pipeline)의 C 컴파일·링킹에 간섭하지 않기를, so that 코드를 과거 마일스톤으로 되돌려도 설계 기록은 안전하게 유지된다.

## Implementation Decisions (구현 결정사항)

- **경로·확장자 및 영역 분리 정책**:
  - 탐색기 루트 기본 보호 폴더를 `docs`, `include`, `src`로 확장하고, 루트 보호 대상에 `docs`를 추가하여 `docs` 폴더 자체의 삭제·이름변경·이동을 차단한다.
  - 경로 검증 계약(`validateEditableSourcePath`)은 `docs/` 하위에서는 `.md` 파일만 허용하고, `src/`·`include/` 하위에서는 기존과 동일하게 `.c`/`.h`만 허용하며, 그 외 루트 경로 생성을 차단한다.
  - `docs/` 하위 폴더 생성·이름변경·삭제·드래그 이동은 `docs/` 트리 내부에서만 허용하며, `docs/`와 `src/`·`include/` 간 교차 드래그 이동은 차단한다.
  - `.md` 파일은 빌드 파이프라인(`BuildConfig`)의 컴파일 소스 및 링크 오브젝트 대상에서 항상 제외한다.
- **`docs/memo.md` 초기 시드 정책**:
  - 초기 템플릿은 간단한 사용 안내, 체크리스트 예시, 기본 `flowchart TD` Mermaid 다이어그램 블록을 포함한다.
  - 신규 세이브 생성 시 및 기존 세이브 로드 시 워크스페이스에 `docs/` 하위 파일이 하나도 없을 때만 `docs/memo.md`를 자동 시드한다. 사용자가 `docs/memo.md`를 이름변경하거나 다른 `.md` 파일만 남긴 상태에서 재로드할 때는 `docs/memo.md`를 중복 생성하지 않는다.
- **마크다운 에디터 2모드 아키텍처**:
  - `C:\localrepo\wiki-editor`의 검증된 Tiptap v3(`@tiptap/react`, `@tiptap/markdown`, `StarterKit`, `TaskList`/`TaskItem`, `TableKit`, 커스텀 `CodeBlock` NodeView) + `mermaid` v12 구현 패턴을 Charge Craft 다크 테마(`--cc-*`)에 맞춰 도입한다.
  - `.md` 파일 탭은 최상위 마크다운 에디터 래퍼(`MarkdownFileEditor`)를 통해 `위지윅`(기본)과 `Raw` 2모드 세그먼트 전환을 제공한다.
  - `위지윅` 모드에서는 마지막으로 내보낸 마크다운 문자열을 추적하여 외부 상태 동기화(보조 창 sync, 파일 전환, `Raw`→`위지윅` 전환) 시 무한 업데이트 루프를 방지하고, 읽기 전용(`readOnly`) 상태에서는 편집과 툴바를 비활성화한다.
  - `Raw` 모드는 CodeMirror에 마크다운 언어 확장(`@codemirror/lang-markdown`)을 적용하고, C 전용 기능(브레이크포인트 거터, 심볼 호버·정의 이동·자동완성, 빌드 진단 밑줄)을 비활성화한다.
- **Mermaid 렌더링 및 인터랙션 계약**:
  - `mermaid` 패키지는 초기 번들 부하를 줄이기 위해 `.md` 문서에서 다이어그램을 렌더링할 때 동적 import로 지연 로드한다.
  - 렌더러(`createMermaidRenderer`)는 직렬 렌더 큐, FNV-1a 해시 기반 LRU 캐시(상한 200개), 동시 요청(in-flight) 중복 제거를 제공하고, `securityLevel: 'strict'` 초기화와 `DOMPurify` SVG sanitize를 이중 적용한다.
  - 편집 중에는 250ms 디바운스로 재렌더링하며, 문법 오류가 발생해도 직전 유효 SVG를 유지한 채 인라인 오류 배너를 표시한다(직전 유효 SVG가 없으면 폴백 오류 박스 표시).
  - 각 Mermaid 블록은 `코드 편집`/`코드 숨기기` 토글, 일반 코드 블록 ↔ `mermaid` 언어 전환, 줌(`0.4x~3.0x`)·드래그 팬·뷰 리셋·하단 높이 조절 리사이즈 핸들(`140px~760px`)을 지원한다.
- **워크벤치 통합 계약**:
  - 메인 2패인 에디터(`PaneWorkspace`)와 분리된 보조 창(`AuxiliaryWindowView`) 모두 `.md` 파일 여부를 판별해 마크다운 에디터로 렌더링하며, 기존 IPC 상태 동기화로 양방향 실시간 편집을 유지한다.
  - 전체 파일 검색(`WorkspaceSearch`) 대상에 `docs/`를 포함하고, 검색 결과 점프(`jumpToLocation`)가 전달되면 마크다운 에디터가 자동으로 `Raw` 모드로 전환하여 해당 줄·열로 커서를 이동시킨다.
  - 챕터 인증 마일스톤 스냅샷(`MilestoneSnapshots`)의 캡처, Diff 계산, `전체 파일 복원`에서 `docs/` 하위 경로를 제외하여 코드 복원 시 메모를 보존한다.
  - 탐색기/탭/보조 창 헤더에 `.md` 전용 SVG 아이콘을 추가하고, UI 변경에 맞춰 `docs/ui-glossary.md`를 최신화한다.

## Testing Decisions (테스트 결정사항)

- **검증 기준**: 구현 세부사항이 아닌 공개 인터페이스, 상태 전이 계약, 사용자 관점의 외부 관찰 동작을 TDD(Red-Green-Refactor)로 검증한다.
- **사전 합의된 테스트 심(Pre-agreed Testing Seams)**:
  - **워크스페이스 경로·시드 심** (`validateEditableSourcePath`, `WorkspacePersistence`/`SaveDirectoryStore` 시드 API): Catches `docs/` vs `src/`·`include/` 확장자 규칙 위반, 재로드 시 `docs/memo.md` 중복 시드, `.md` 파일의 빌드 설정 혼입 / Misses UI 탐색기 렌더링 및 드래그 앤 드롭 상호작용.
  - **탐색기 트리 모델·컴포넌트 심** (`ExplorerSidebar`, `buildExplorerTree`, `resolveNewFolderPath`, `planExplorerMove`): Catches `docs` 루트 보호 누락, 하위 폴더 CRUD 오류, `docs/` ↔ `src/` 교차 이동 허용 버그, `.md` 아이콘 미표시 / Misses 실제 Tiptap 에디터 본문 렌더링.
  - **Mermaid 렌더러 심** (`createMermaidRenderer` + 목 `MermaidDriver` 주입): Catches LRU 캐시 키 충돌, 동시 요청 중복 실행, 직렬 큐 순서 깨짐, XSS 스크립트/속성 sanitize 누락, 빈 코드·오류 격리 실패 / Misses 실제 브라우저 SVG 레이아웃 및 `mermaid` 라이브러리 문법 파싱 자체.
  - **마크다운 에디터 컴포넌트 심** (`MarkdownFileEditor`, `WysiwygMarkdownEditor`, `MarkdownCodeBlockNodeView`): Catches `위지윅` 기본 모드 미적용, `위지윅`↔`Raw` 전환 시 내용 유실·루프, 서식 툴바·표 편집·`Mermaid 삽입` 미동작, 오류 시 직전 SVG 소실 / Misses 실제 Electron 창 간 IPC 동기화.
  - **워크벤치 통합 심** (`WorkspaceSearch`, `MilestoneSnapshots`, `PaneWorkspace`, `AuxiliaryWindowView`): Catches `Ctrl+Shift+F`에서 `docs/` 누락 및 점프 시 `Raw` 전환 실패, 스냅샷 복원 시 `docs/` 덮어쓰기, 메인/보조 창 `.md` 에디터 분기 누락 / Misses 실제 Electron 멀티 윈도우 포커스 및 패키징된 프로덕션 바이너리 동작.
- **참고 기존 테스트 패턴(Prior Art)**: Vitest + React Testing Library + jsdom 기반의 기존 `ExplorerSidebar`, `PaneWorkspace`, `AuxiliaryWindowView`, `SaveDirectoryStore`, `WorkspaceSearch`, `MilestoneSnapshots` 단위/통합 테스트 패턴을 따른다.

## Out of Scope (범위 제외 사항)

- `Preview` 단독 모드 및 `Split`(좌 Raw / 우 Preview) 모드 (본 작업에서는 `위지윅` + `Raw` 2모드만 제공)
- Mermaid 다이어그램의 SVG/PNG 파일 내보내기 및 이미지 클립보드 복사 액션
- YAML 프론트매터 편집기, 로컬 이미지 파일 첨부/드래그 업로드, 문서 간 위키 링크(`[[...]]`) 자동완성
- `docs` 외 루트 레벨 임의 커스텀 폴더 생성

## Further Notes (기타 참고사항)

- `mermaid` 패키지는 용량이 크므로 정적 import 대신 동적 `import('mermaid')`로 지연 로딩하여 앱 초기 기동 및 C 코드 편집 성능에 영향을 주지 않도록 한다.
- Mermaid SVG 렌더링 출력은 반드시 `securityLevel: 'strict'`와 `DOMPurify` sanitize를 모두 거쳐 인젝션 위험을 차단한다.
