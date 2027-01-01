# 04 — `WorkbenchShell`·`AuxiliaryWindowView` 얇은 뷰 전환 및 정리

**Spec:** [spec.md](../spec.md)

**What to build:** `WorkbenchShell`과 `AuxiliaryWindowView`가 헤드리스 런타임 스냅샷 구독과 의도 명령 호출만 수행하는 얇은 뷰 바인딩이 되도록 전환하고, 이관 완료된 중복 React 상태·그림자 ref·4단계 수동 리셋 헬퍼·중복 해석 로직을 제거한다.

**Blocked by:** 03-headless-auxiliary-window-sync-state-machine

**Status:** ready-for-agent

- [ ] `WorkbenchShell`의 시뮬레이션·빌드·디버그·보조 창 상태 관리와 4단계 수동 리셋 체인이 제거되고 헤드리스 런타임으로 위임된다.
- [ ] `AuxiliaryWindowView`의 중복 커리큘럼/파일/브레이크포인트/실행 줄 해석 로직이 제거되고 공유 헬퍼를 사용한다.
- [ ] 타입체크, 단위 테스트, 워크벤치/보조 창/디버거/`Verify` 통합 E2E 테스트가 모두 통과하고 필요 시 `docs/ui-glossary.md`를 동기화한다.
