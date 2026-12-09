# 07 — 워크스페이스 심볼 및 #include 헤더 자동완성

**Spec:** [spec.md](../spec.md)

**What to build:** 워크스페이스 내 사용자 정의 및 공개 시스템 헤더 심볼(함수·매크로·구조체/`typedef`/열거형·전역변수, 시그니처 `detail` 포함)과 `#include` 헤더명 자동완성을 C 에디터에 통합한다.

**Blocked by:** `02-c-symbol-indexer-and-go-to-definition`

**Status:** ready-for-agent

- [ ] 일반 C 코드 작성 중 인덱싱된 워크스페이스 심볼(사용자 파일 + 공개 시스템 헤더)이 중복 없이 정의 우선으로 자동완성 후보(시그니처 `detail`, 심볼 종류, 파일명 포함)에 제안된다.
- [ ] `#include "` 또는 `#include <` 입력 문맥에서는 프로젝트 헤더 및 공개 시스템 헤더명이 자동완성 후보로 제안된다.
- [ ] `Makefile` 편집 모드에서는 C 워크스페이스 심볼 자동완성이 비활성화된다.
- [ ] UI 용어 사전(`docs/ui-glossary.md`)에 워크스페이스 심볼·헤더 자동완성을 반영하고 타입체크 및 단위/통합 테스트를 통과한다.
