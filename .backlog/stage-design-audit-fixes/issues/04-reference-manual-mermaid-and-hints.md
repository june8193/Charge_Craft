# 04 — Reference Manual Mermaid 상태 전이도 및 힌트·가이드 정비

**Spec:** [spec.md](../spec.md)

**What to build:** `Reference Manual` 섹션이 인라인 Mermaid 상태 전이 다이어그램을 렌더링·마크다운 복사할 수 있도록 확장해 `iec-cp-states`, `iec-fault-latch`, `iec-evse-state-machine`에 상태 전이도를 수록하고, `1-5`~`2-4` 7개 스테이지의 3단계 힌트를 정답 C 코드 직공개에서 의사코드 스케치로 통일하며, `1-4` `INT32_MIN` 부호 오버플로 회피 가이드를 보강한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] `ManualSection` 데이터 모델이 선택적 Mermaid 다이어그램을 지원하며, `SectionDetailView`에서 `MermaidDiagramView`로 렌더링되고 마크다운 전체 복사 포매터에도 포함된다.
- [ ] `iec-cp-states`, `iec-fault-latch`, `iec-evse-state-machine` 섹션에 유효한 Mermaid 상태 전이 다이어그램이 수록되어 인게임에서 정상 렌더링된다.
- [ ] `1-5`, `ch1-cert`, `2-1`, `2-2`, `b1`, `2-3`, `2-4`의 3단계 힌트가 완성된 C 코드 대신 의사코드/구조적 방향 안내로 통일된다.
- [ ] `C & Build Guide`에 `uart0_put_dec`의 `INT32_MIN(-2147483648)` 부호 오버플로 회피 원리가 명확히 보강되고, 관련 단위/렌더러 테스트가 통과한다.
