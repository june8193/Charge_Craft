# 06 — 데이터 테이블 시맨틱·스티키 헤더·컨테이너 쿼리 및 오프스크린 렌더링 최적화

**Spec:** [spec.md](../spec.md)

**What to build:** `CAN-FD`, `PLC/V2G`, `Build Pipeline`, `Reference Manual` 데이터시트 테이블에 `<caption>`, `<th scope="col">`, 키보드 스크롤 가능한 `role="region"` 래퍼, 스티키 `thead`, `@container` 대응을 추가하고, 초기 뷰포트 밖 오프스크린 대량 섹션에만 `content-visibility: auto` + `contain-intrinsic-size`를 적용한다.

**Blocked by:** 01-browser-policy-and-ime-safe-enter-submit

**Status:** ready-for-agent

- [ ] `CAN-FD`, `PLC/V2G`, `Build Pipeline`, 데이터시트 테이블 모두가 `<caption>`과 `<th scope="col">` 시맨틱을 갖춘다.
- [ ] 스크롤 가능한 테이블 래퍼에 `tabindex="0"`, `role="region"`, 접근 가능한 이름(`aria-label`/`aria-labelledby`), `container-type: inline-size` 및 스티키 `thead`가 적용된다.
- [ ] `content-visibility: auto`는 초기 뷰포트 상단 요소가 아닌 오프스크린 대량 섹션(매뉴얼 하단 섹션·대용량 프레임 로그 영역 등)에만 `contain-intrinsic-size`와 짝지어 적용된다.
- [ ] 관련 모니터·빌드 파이프라인·데이터시트·드로어 UI 테스트가 모두 통과한다.
