# 05 — 하단 통합 패널 및 `Oscilloscope`/`Watch & MMIO` 분할

**Spec:** [spec.md](../spec.md)

**What to build:** `Oscilloscope`와 기존 에디터 하단 드로어 5탭(`Diag`, `Raw Log`, `.i Preview`, `Watch & MMIO`, `UART0`)을 높이 드래그 리사이즈·접기·최대화 가능한 단일 하단 패널로 통합하고, 스냅샷 커서나 디버깅 시 하단 패널을 좌·우 분할하여 `Oscilloscope`와 `Watch & MMIO`를 나란히 볼 수 있게 한다.

**Blocked by:** 02-vscode-workbench-shell-and-sidebars

**Status:** ready-for-agent

- [ ] 하단 패널 상단 경계 드래그 리사이즈(더블클릭 초기화), 접기/닫기(`✕`), 최대화/복원(`□`)이 동작하며 상태가 영속성에 저장된다.
- [ ] `1-1` 스테이지에서는 `Oscilloscope` 탭이 잠금(`🔒`) 상태로 비활성화되고 `Diag`가 기본 탭이 되며, `1-3` 클리어 전에는 `UART0` 탭이 잠금 상태로 유지된다.
- [ ] 하단 패널 좌·우 분할 토글(`Oscilloscope` + `Watch & MMIO` 동시 보기) 및 비율 조절이 동작하며, `Oscilloscope` 파형 캔버스 클릭 시 `Read-Only Snapshot` 커서 배너와 우측 `Watch & MMIO` 레지스터·전역변수 값이 즉시 동기화된다.
- [ ] `Diag` 카드 클릭 시 중앙 에디터 해당 파일/줄로 점프하고 `Quick Fix`가 동작한다.
- [ ] `WorkbenchShell` + `createInMemoryWorkspaceBridge` 심에서 하단 패널 탭 전환, 좌·우 분할, 스냅샷 커서 연동, 잠금 슬롯 테스트가 통과한다.
