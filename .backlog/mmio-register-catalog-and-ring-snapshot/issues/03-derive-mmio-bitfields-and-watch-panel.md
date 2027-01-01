# 03 — `MmioBitfields`·초기 스냅샷·`DebugWatchPanel` 카탈로그 파생 전환

**Spec:** [spec.md](../spec.md)

**What to build:** 수동 50개 문자열 맵(`MmioBitfields`), 수백 줄의 `WATCHED_MMIO_REGISTERS` 하드코딩 정의(`DebugWatchPanel`), 그리고 초기 스냅샷 기본값을 단일 MMIO 레지스터 디스크립터 카탈로그 파생으로 교체하고 `Watch & MMIO` UI 표시 정합성을 검증한다.

**Blocked by:** 01-mmio-register-descriptor-catalog, 02-indexed-zero-gc-snapshot-ring-buffer

**Status:** ready-for-agent

- [ ] `MmioBitfields`가 수동 문자열 맵 없이 카탈로그에서 주소/비트필드 조회를 파생하며 `PLC0` TCP 레지스터까지 지원한다.
- [ ] `DebugWatchPanel`이 중복 레지스터·비트필드 상수 정의 대신 카탈로그 메타데이터를 사용해 행을 렌더링한다.
- [ ] 초기 스냅샷 기본값이 카탈로그 리셋 값과 일치한다.
- [ ] 디버거/오실로스코프 워크플로 UI 테스트가 모두 통과하고 UI 설명 변경 시 `docs/ui-glossary.md`를 동기화한다.
