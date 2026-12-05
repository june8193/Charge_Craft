# 01 — Windows NSIS 인스톨러 및 GitHub 퍼블리시 설정

**Spec:** [spec.md](../spec.md)

**What to build:** Windows 패키징 타겟을 사용자 선택형 NSIS 인스톨러(`Charge-Craft-Setup-${version}.exe`)로 전환하고, 기존 LLVM 사이드카 번들링과 로컬 언팩(`--dir`) 디버그 스크립트를 유지하며, GitHub Releases 퍼블리시 설정을 구성한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] Windows 빌드 타겟을 사용자 선택형 NSIS(`oneClick: false`, `perMachine: false`, 설치 경로 변경 허용, 바탕화면·시작메뉴 바로가기 생성, 바로가기 이름 `Charge Craft`, 아티팩트명 `Charge-Craft-Setup-${version}.${ext}`)로 설정한다.
- [ ] GitHub Releases 퍼블리시 설정(`provider: "github"`, `owner: "june8193"`, `repo: "Charge_Craft"`, `releaseType: "release"`)을 추가한다.
- [ ] 기존 `.toolchain/llvm` 사이드카 `extraResources` 필터 및 로컬 언팩(`--dir`) 확인용 빌드 스크립트를 유지한다.
- [ ] 기존 `typecheck` 및 단위 테스트가 오류 없이 통과하는지 검증한다.
