# Spec: Charge Craft 공식 홍보 페이지 및 전용 업데이트 소식(Changelog) 웹페이지

## Problem Statement (문제 정의)

현재 Charge Craft는 GitHub Releases를 통해 Windows NSIS 설치파일(`Charge-Craft-Setup-${version}.exe`)을 배포하고 있으나, 외부 방문자가 게임의 정체성(EVSE · EVCC 펌웨어 및 C `Build Pipeline` 학습 게임)과 현재 완성된 도킹 워크벤치 UI 구성을 한눈에 파악하고 설치파일(`.exe`)을 내려받거나 버전별 변경 내역(`CHANGELOG.md`)을 웹에서 바로 열람할 수 있는 공식 홍보 웹사이트가 없다.

## Solution (해결 방안)

1. **Electron 앱 번들과 완전 격리된 정적 멀티페이지 홍보 사이트**: 공개 저장소(`june8193/Charge_Craft`)의 무료 GitHub Pages로 서비스되는 정적 멀티페이지 웹(`홈 홍보 페이지` + `전용 업데이트 소식 페이지`)을 구축하며, 기존 데스크톱 앱 패키징 산출물과 완전히 분리된 빌드 파이프라인을 사용한다.
2. **Charge Craft 다크 에디토리얼 스크롤 레이아웃 & 4탭 쇼케이스 슬롯**: `ieumoffice.com`의 에디토리얼 스크롤 독서 흐름(상단 고정 헤더, 2단 비대칭 섹션 헤더, 넓은 여백과 `1px` 구분선)을 인게임 다크 테마(`#18181b` 계열)로 구성하고, EVSE(현재 IEC 61851-1 AC 충전기 실습 환경) · EVCC(향후 확장 예정) 소개, 교체 가능한 4탭 화면 쇼케이스 슬롯(현재 다크 와이어프레임 플레이스홀더), 4대 워크벤치 화면 구성 소개, 만든이 표기 없이 문의 이메일(`june8193@gmail.com`)만 담은 푸터를 제공한다.
3. **최신 GitHub Release Windows 인스톨러 직접 다운로드 & 3단계 설치 안내**: 빌드 시점 버전을 기본 다운로드 메타데이터로 내장하고, 클라이언트 로드 시 GitHub Releases `latest` API로 실제 게시된 `.exe` 다운로드 URL·버전·파일 용량(`MB`)을 자동 반영(미배포 `404` 시 Releases 목록 페이지 폴백, 네트워크 오류 시 기본 URL 유지)하며, 코드 서명 미적용에 따른 Windows SmartScreen(`추가 정보 → 실행`) 및 내장 RISC-V 컴파일러 안내를 3단계로 제공한다.
4. **루트 `CHANGELOG.md` 자동 연동 전용 `업데이트 소식` 페이지(`/changelog/`) & GitHub Pages 자동 배포**: 상단 `업데이트 소식` 메뉴 및 히어로 최신 버전 배지 클릭 시 전용 페이지로 이동해 빌드 시점 파싱·정제된 전체 변경 내역(내부 개발 스펙 링크 자동 제거, 안전한 인라인 마크다운 렌더링)을 바로 열람할 수 있게 하고, `master` 브랜치 푸시 시 GitHub Actions가 자동으로 정적 사이트를 빌드해 GitHub Pages에 배포한다.

## User Stories (사용자 스토리)

1. As a prospective learner, I want to read Charge Craft's core identity (`EVSE` · `EVCC` firmware & C `Build Pipeline` learning game, noting current IEC 61851-1 `EVSE` scope and planned `EVCC` expansion) in a natural top-to-bottom editorial scroll flow without dense curriculum or roadmap tables, so that I immediately grasp what the game offers.
2. As a prospective learner, I want to explore the 4 core docked workbench areas (C/Makefile editor & build diagnostics, 2D PCB `Testbed` with Sandbox/Verify, `Oscilloscope` & Watch/MMIO, built-in `Docs & Reference Manual`) and switch across the 4-tab UI showcase frame, so that I understand the in-game workflow before installing.
3. As a maintainer, I want to swap real in-game screenshots into the 4-tab showcase slots later via declarative image metadata without restructuring UI components or bloating the desktop `.exe` bundle, so that visuals stay decoupled from the desktop app.
4. As a Windows 10/11 user, I want to download the latest `Charge-Craft-Setup-${version}.exe` directly from the promotional page (with automatic latest release asset resolution and safe fallback when no release is published yet) and follow the 3-step SmartScreen (`추가 정보 → 실행`) & bundled RISC-V compiler guide, so that I can install and launch smoothly.
5. As a visitor, I want to click the `업데이트 소식` navigation menu (or hero latest-version pill) to move to a dedicated Changelog webpage where all versions from `CHANGELOG.md` are readable immediately with version jump pills, release dates, category badges, GitHub Release tag links, and no internal developer spec clutter, so that I can review release history comfortably on the web.
6. As a visitor, I want to access the GitHub repository (`https://github.com/june8193/Charge_Craft`), GitHub Releases, Issues, and direct inquiry email (`mailto:june8193@gmail.com`, without creator name display) from navigation and footer, so that I can inspect the project or ask questions.
7. As a maintainer, I want pushing updates or shipping a new release on `master` to automatically verify, build, and deploy the updated promotional and Changelog pages to GitHub Pages without interfering with Electron desktop builds, so that the website stays in sync with zero manual effort.

## Implementation Decisions (구현 결정사항)

- **데스크톱 런타임 격리 및 스택 재사용 (ADR-0007, ADR-0008 준수)**:
  - 웹 브라우저 내 게임 실행을 추가하지 않고 데스크톱 인스톨러 배포·소개 전용 정적 멀티페이지로 한정한다.
  - 홍보 사이트 전용 빌드 설정과 독립 출력 디렉터리(Git 추적 제외)를 사용해 데스크톱 앱 빌드 산출물과 완전히 격리하며, 홍보용 정적 에셋 디렉터리도 데스크톱 공용 에셋과 분리해 향후 고해상도 스크린샷 추가 시 인스톨러 용량 증가를 원천 차단한다.
  - 신규 패키지 의존성 추가 없이 기존 React, Pretendard, JetBrains Mono, Vite 스택을 재사용하고 프로젝트 타입체크 대상에 홍보 사이트 모듈을 포함한다.
- **멀티페이지 상대 경로 계약**:
  - GitHub Pages 서브패스(`/<repo>/` 및 `/<repo>/changelog/`)와 로컬 프리뷰·추후 커스텀 도메인 모두에서 라우팅 핵이나 `404` 없이 동작하도록 상대 에셋 베이스(`base: './'`)와 실제 정적 멀티페이지 엔트리(`홈` 루트 엔트리 및 `changelog` 하위 디렉터리 엔트리)를 사용한다.
  - 공용 헤더·푸터는 현재 페이지 컨텍스트(`'home' | 'changelog'`)에 따라 섹션 스크롤 앵커(`#overview`, `#workbench`, `#download`)와 페이지 간 상대 이동 링크를 일관되게 생성한다.
- **다크 에디토리얼 디자인 토큰 & 레이아웃 리듬**:
  - 프로토타입(`promotional-page-prototype.html`)에서 확정된 인게임 다크 테마 토큰(`#18181b` 배경, `#1f1f23` 서피스, `#242429` 보조 서피스, `#2b2b31` `1px` 구분선, `#34343a` 카드 보더, `#3b6ea5`/`#7db4eb` 스틸 블루 액센트, `#4ec98b` 그린, `#d9a043` 앰버, `#e06c75` 레드)을 적용하며, `360px` 모바일부터 데스크톱(`max-width: 1040px`)까지 반응형으로 동작한다.
  - 공용 푸터에는 브랜드 한 줄 설명, 빠른 링크(`홈`, `업데이트 소식`, `GitHub`, `Releases`, `Issues`), 그리고 만든이 표기 없이 문의 이메일(`june8193@gmail.com`, `mailto:` 링크)만 노출한다.
- **4탭 쇼케이스 슬롯 스키마 (프로토타입 `promotional-page-prototype.html` 확정 계약)**:
  ```ts
  export type ShowcaseTabId = 'workbench' | 'testbed' | 'manual' | 'home';

  export interface ShowcaseTabItem {
    id: ShowcaseTabId;
    tabLabel: string;
    tabSubLabel: string;
    captionTitle: string;
    captionDescription: string;
    imageSrc?: string;
    imageAlt?: string;
  }
  ```
  - `imageSrc`가 비어 있을 때는 프로토타입에서 확정한 탭별 다크 와이어프레임 레이아웃 윤곽과 슬롯 안내 배지를 렌더링하고, `imageSrc`가 지정되면 동일 32px 커스텀 타이틀바 프레임 안에 실제 스크린샷 이미지를 렌더링한다.
- **최신 Windows 인스톨러 다운로드 리졸버 상태 계약 (프로토타입 및 배포 규격 확정)**:
  ```ts
  export interface InstallerDownloadInfo {
    version: string;
    fileName: string;
    downloadUrl: string;
    sizeLabel?: string;
    isFallbackReleasesPage: boolean;
  }
  ```
  - 초기 상태는 빌드 시점 앱 버전을 사용해 `Charge-Craft-Setup-${version}.exe` 및 `https://github.com/june8193/Charge_Craft/releases/download/v${version}/Charge-Craft-Setup-${version}.exe`(`isFallbackReleasesPage: false`)로 구성한다.
  - 마운트 시 주입 가능한 `fetch`로 `https://api.github.com/repos/june8193/Charge_Craft/releases/latest`를 조회하여:
    - `200 OK` 응답 내 `.exe` 에셋이 존재하면 `tag_name`(선행 `v` 정규화), 해당 에셋 `name`, `browser_download_url`, `MB` 단위 `sizeLabel`로 갱신한다.
    - `404` 응답(아직 공개 릴리즈가 하나도 없는 상태)이면 깨진 다운로드 링크를 방지하기 위해 `downloadUrl`을 `https://github.com/june8193/Charge_Craft/releases`로 전환하고 `isFallbackReleasesPage: true`로 표시한다.
    - 네트워크 오류·타임아웃·레이트 리밋(`403`/`429` 등) 또는 `.exe` 에셋 미포함 응답 시에는 초기 빌드 버전 기반 다운로드 정보를 그대로 유지한다.
- **`CHANGELOG.md` 정제 파서 & 안전한 인라인 마크다운 토큰 계약 (프로토타입 확정)**:
  ```ts
  export type ChangelogCategory = 'Added' | 'Changed' | 'Fixed' | 'Removed';

  export interface ChangelogSection {
    category: ChangelogCategory | (string & {});
    items: string[];
  }

  export interface ChangelogRelease {
    version: string;
    date: string;
    sections: ChangelogSection[];
  }

  export type InlineMarkdownToken =
    | { type: 'text'; value: string }
    | { type: 'code'; value: string }
    | { type: 'strong'; children: InlineMarkdownToken[] }
    | { type: 'link'; label: string; href: string };
  ```
  - 빌드 시점에 루트 `CHANGELOG.md` 원문을 읽어 `## [X.Y.Z] - YYYY-MM-DD` 릴리즈와 `### <Category>` 섹션, `- ` 항목을 순서대로 파싱한다(최신 버전이 첫 번째 항목이며 `Latest` 배지 부여).
  - 공개 웹페이지 가독성을 위해 내부 백로그 스펙 참조 괄호 링크(단일 `([상세 스펙](.backlog/...))` 및 복수 쉼표 연결 `([…](.backlog/...), […](.backlog/...))`)와 단독 `.backlog/...` 마크다운 링크를 빈 괄호·잔여 쉼표·불필요한 공백 없이 정제한다.
  - XSS 위험이 있는 `dangerouslySetInnerHTML`을 사용하지 않고 `InlineMarkdownToken` 트리로 변환해 `**강조**`(내부 중첩 `` `인라인 코드` `` 포함), 단독 `` `인라인 코드` ``, 외부 `https://` 링크만 안전하게 React 엘리먼트로 렌더링한다.
- **GitHub Pages CI 자동 배포**:
  - `master` 브랜치에서 홍보 사이트 관련 소스/설정, 앱 버전 메타데이터, 아이콘, 또는 `CHANGELOG.md`가 변경되거나 수동 트리거(`workflow_dispatch`)될 때 Linux 러너에서 의존성 설치 → 타입체크 → 단위 테스트 → 홍보 사이트 정적 빌드를 수행하고 공식 GitHub Pages 배포 액션(`configure-pages` → `upload-pages-artifact` → `deploy-pages`)으로 배포한다(LLVM 사이드카 설치 불필요).

## Testing Decisions (테스트 결정사항)

- 검증 기준: 내부 구현 세부사항이 아닌 공개 인터페이스와 사용자 관점의 외부 관찰 동작을 검증한다.
- 핵심 모듈 및 테스트 심(Test Seam):
  1. **메인 홍보 페이지 UI & 최신 인스톨러 리졸버 통합 심** (주입 가능한 `fetch` 어댑터와 빌드 버전을 입력받는 메인 홍보 페이지 렌더링 진입점)
     - **Catches**: EVSE·EVCC 소개 및 워크벤치 4영역 누락, 4탭 쇼케이스 전환(플레이스홀더 ↔ 이미지 슬롯 렌더링), GitHub Releases `latest` API 응답별 상태 전이(`200` `.exe` URL·용량 갱신 / `404` Releases 목록 폴백 / 네트워크 실패 시 기본 `.exe` URL 유지), 3단계 SmartScreen 설치 안내, GitHub 링크·`업데이트 소식` 이동 링크·푸터 문의 이메일(`mailto:june8193@gmail.com`, 만든이 미표시) 회귀.
     - **Misses**: 실제 브라우저 뷰포트에서의 CSS 스티키 블러·스크롤 시각 품질 및 실제 GitHub API 원격 네트워크 응답.
  2. **Changelog 파서·정제기 및 전용 업데이트 소식 페이지 렌더링 심** (`CHANGELOG.md` 원문 문자열을 파싱·정제해 렌더링하는 업데이트 소식 페이지 진입점)
     - **Catches**: Keep a Changelog 버전·날짜·카테고리 파싱 누락, 단일·복수 내부 개발 스펙 링크(`.backlog/...`) 미제거 또는 빈 괄호 잔류, 강조 구문 내 중첩 인라인 코드(`**…\`code\`…**`) 렌더링 오류, 버전 점프 앵커·홈 복귀 링크 누락 및 실제 저장소 `CHANGELOG.md` 파싱 무결성 회귀.
     - **Misses**: 실제 정적 웹 서버 배포 후 하위 경로(`/changelog/`)에서의 번들 에셋 로딩.
  3. **정적 멀티페이지 프로덕션 빌드 및 번들 격리 검증 심** (홍보 사이트 정적 빌드 실행 및 출력 산출물 검증)
     - **Catches**: 홈과 업데이트 소식 멀티페이지 HTML 엔트리 미생성, 하위 페이지 상대 에셋 경로 깨짐, 홍보 사이트 빌드 산출물이 기존 Electron 앱 빌드 디렉터리로 혼입되는 번들 오염 회귀.
     - **Misses**: GitHub 저장소 웹 설정(`Settings → Pages → Source: GitHub Actions`) 누락 및 GitHub Actions 원격 배포 권한 문제.
- *(위 심 목록은 `/ticket-runner`의 사전 합의된 심(Pre-agreed Seams)으로 사용된다.)*
- 참고할 기존 테스트 패턴(Prior art): 기존 `extractReleaseNotes` 파서 단위 테스트 및 렌더러 `HomeScreen`·테마 토큰 단위 테스트 패턴.

## Out of Scope (범위 제외 사항)

- Ch 0~5 스테이지별 상세 커리큘럼 표 및 세부 로드맵 섹션 (향후 게임 콘텐츠 완성 후 추가)
- 실제 인게임 스크린샷 이미지 촬영 및 삽입 (이번 범위에서는 교체 가능한 슬롯과 와이어프레임 자리만 구축)
- 웹 브라우저 내 게임플레이 / WASM 에뮬레이션 데모 (ADR-0007 준수)
- 다국어(영문 등) 전환 UI, 별도 백엔드 다운로드 카운터, 커스텀 도메인 설정
- Windows Authenticode 코드 서명 적용

## Further Notes (기타 참고사항)

- `master` 반영 후 GitHub 저장소 설정에서 최초 1회 저장소 `Public` 공개 확인 및 `Settings → Pages → Build and deployment → Source: GitHub Actions` 활성화가 필요하다.
- 홍보 사이트는 `src/renderer/workbench/` 인게임 UI를 변경하지 않으므로 인게임 `docs/ui-glossary.md` 변경 대상에 해당하지 않는다.
