# 03 — 멀티페이지 산출물·번들 격리 검증 및 GitHub Pages 자동 배포 워크플로우

**Spec:** [spec.md](../spec.md)

**What to build:** 홍보 사이트 프로덕션 멀티페이지 빌드 산출물(홈·업데이트 소식 HTML 엔트리 및 하위 페이지 상대 에셋 경로)과 기존 Electron 데스크톱 빌드 산출물 간 완전 격리를 자동 검증하는 빌드 통합 테스트를 추가하고, `master` 브랜치 변경 푸시 시 타입체크·단위 테스트·정적 빌드 후 GitHub Pages로 자동 배포하는 GitHub Actions 워크플로우를 구축한다.

**Blocked by:** 02-dedicated-changelog-page-and-parser

**Status:** resolved

- [ ] 홍보 사이트 정적 프로덕션 빌드를 실행해 루트 홈 HTML과 하위 `changelog` HTML 엔트리가 모두 생성되고 상대 에셋 참조 경로가 유효하며, 기존 Electron 렌더러 빌드 출력물에 홍보 사이트 전용 산출물이 혼입되지 않음을 검증하는 통합 테스트를 작성·통과시킨다.
- [ ] `master` 브랜치에 홍보 사이트, 앱 버전 메타데이터, 아이콘, 또는 `CHANGELOG.md` 변경이 푸시되거나 수동 실행(`workflow_dispatch`)될 때 Linux 러너에서 의존성 설치 → `typecheck` → 단위 테스트 → 홍보 사이트 정적 빌드 후 공식 GitHub Pages 액션(`configure-pages`, `upload-pages-artifact`, `deploy-pages`, 최소 권한 `contents: read`, `pages: write`, `id-token: write`)으로 배포하는 워크플로우를 작성한다.
- [ ] 전체 `typecheck`, 단위 테스트, 홍보 사이트 프로덕션 빌드, 기존 렌더러 프로덕션 빌드가 모두 오류 없이 통과하는지 확인한다.
