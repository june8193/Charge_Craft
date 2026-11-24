# 06 — Electron 사이드카 패키징 검증 및 전체 22스테이지 골든 회귀 수트

**Spec:** [spec.md](../spec.md)

**What to build:** OS별(Windows/Linux) 최소 `clang`/`ld.lld` 사이드카 `extraResources` 번들링 및 `electron:dist` 패키징 검증을 마무리하고, 전체 22개 스테이지(`1-1`~`ch5-cert` + `B1`, `B2`) 골든 펌웨어 E2E 회귀 수트를 구축해 배포 준비를 완료한다.

**Blocked by:** 03-ch5-state-machine-and-final-certification, 04-reference-manual-completion-and-editor-hover, 05-persistence-snapshots-upcaster-and-zip

**Status:** ready-for-agent

- [ ] Windows 및 Linux 타겟의 최소 LLVM 사이드카(`clang`, `ld.lld` 및 필수 런타임 라이브러리) `extraResources` 구성과 패키지 모드 리소스 경로 해석을 검증하고 `electron:dist` 빌드를 성공시킨다
- [ ] Ch 1~5 20개 메인 스테이지와 선택 보너스 `B1`, `B2`를 포함한 전체 22개 스테이지의 결정론적 골든 C 펌웨어 E2E 회귀 수트를 구축해 단일 실행으로 전부 통과한다
- [ ] `npm run typecheck`, `npm test`, `npm run electron:dist` 전체 릴리즈 게이트 통과를 확인한다
