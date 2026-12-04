# 04 — 미저장(`●`) 및 진단 에러·경고 배지와 상위 폴더 버블업

**Spec:** [spec.md](../spec.md)

**What to build:** `WorkbenchShell`의 미저장 파일 상태(`dirtyPaths`)와 빌드 진단(`diagnostics`)을 `ExplorerSidebar`에 연동해 파일 행의 미저장 `●`·에러/경고 카운트 배지와 상위 폴더 상태 점(dot) 버블업을 구현한다.

**Blocked by:** 01-nested-tree-and-vscode-layout

**Status:** ready-for-agent

- [ ] `dirtyPaths`에 포함된 파일 행 우측에 미저장 인디케이터(`●`)를 표시하고, 저장 완료 시 즉시 제거한다.
- [ ] `diagnostics`에 에러 또는 경고가 있는 파일 행에 심각도별 색상 강조와 건수 배지를 표시한다(에러와 경고가 함께 있으면 에러 우선 또는 합산/대표 심각도 규칙을 일관되게 적용).
- [ ] 하위 파일에 에러 또는 경고가 존재하면 모든 조상 폴더 행에 상태 점(dot)을 버블업하여 표시하며, 하위 폴더에 에러와 경고가 혼재할 경우 에러 상태가 경고보다 우선한다.
- [ ] 트리 모델 순수 함수 단위 테스트와 `WorkbenchShell` 통합 테스트로 미저장 `●` 전환 및 진단 에러·경고 배지·상위 폴더 버블업을 검증한다.
