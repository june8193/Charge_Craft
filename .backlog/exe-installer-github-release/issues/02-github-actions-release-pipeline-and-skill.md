# 02 — GitHub Actions 릴리즈 파이프라인 및 release-charge-craft 스킬 연동

**Spec:** [spec.md](../spec.md)

**What to build:** `CHANGELOG.md` 릴리즈 노트 추출 스크립트와 `v*` 태그 푸시 시 자동 검증·NSIS 패키징·GitHub Releases 즉시 공개 업로드를 수행하는 GitHub Actions 워크플로우를 구축하고, `release-charge-craft` 스킬이 annotated tag `vX.Y.Z` 생성·푸시로 CI 릴리즈를 트리거하도록 연동한다.

**Blocked by:** 01-nsis-installer-and-publish-config

**Status:** ready-for-agent

- [ ] TDD로 `CHANGELOG.md`에서 지정 버전(`v` 접두사 포함/미포함, CRLF/LF, 누락 버전 폴백)의 릴리즈 노트 본문을 추출하는 함수 및 CLI 스크립트를 작성하고 단위 테스트를 통과시킨다.
- [ ] `v*` 태그 푸시 시 `windows-latest`에서 `npm ci` → LLVM 사이드카 캐시·설정 → `typecheck` → `test:all`(`unit` + `e2e`) → `electron:build` → 릴리즈 노트 추출 → GitHub Release 생성/갱신(즉시 공개) → `electron-builder --win --publish always` 업로드를 수행하는 릴리즈 워크플로우를 구성한다.
- [ ] `release-charge-craft` 스킬의 5단계(로컬 `typecheck` + `test:all` + `electron:build` 검증)는 유지하고, 6단계(Ship)에 `vX.Y.Z` annotated tag 생성, `master`와 태그 동시 푸시 및 GitHub Actions 워크플로우 결과 확인 안내를 반영한다.
