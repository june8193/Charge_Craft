# 01 — 다크 에디토리얼 메인 홍보 페이지, 탭 쇼케이스 슬롯 및 Windows 인스톨러 다운로드

**Spec:** [spec.md](../spec.md)

**What to build:** Electron 데스크톱 앱 번들과 완전히 격리된 정적 홍보 사이트 빌드·타입체크 기반을 구성하고, 확정된 프로토타입(`promotional-page-prototype.html`)의 다크 에디토리얼 톤 메인 홍보 페이지(상단 고정 내비게이션, EVSE·EVCC 히어로, 교체 가능한 4탭 워크벤치 쇼케이스 슬롯 및 와이어프레임 플레이스홀더, 간략한 게임 소개, 4대 워크벤치 화면 구성 섹션, GitHub Releases `latest` API 연동 `.exe` 다운로드 리졸버·폴백 및 3단계 SmartScreen 설치 안내, 문의 이메일 전용 푸터)를 TDD로 구현한다.

**Blocked by:** None — can start immediately

**Status:** resolved

- [ ] 기존 데스크톱 앱 빌드 산출물 및 공용 에셋과 분리된 홍보 사이트 전용 Vite 빌드·프리뷰 스크립트와 Git 무시 규칙을 구성하고, 프로젝트 타입체크(`typecheck`) 대상에 홍보 사이트 모듈을 포함한다.
- [ ] 주입 가능한 `fetch` 기반 최신 Windows 인스톨러 리졸버를 TDD로 구현한다(빌드 버전 기본 `.exe` URL 제공, GitHub Releases `latest` `200` 응답 시 `.exe` 에셋 URL·버전·`MB` 용량 갱신, `404` 미배포 시 Releases 목록 페이지 안전 폴백, 네트워크·레이트 리밋 오류 시 기본 URL 유지).
- [ ] Charge Craft 다크 테마 토큰(`#18181b` 계열) 기반 반응형 에디토리얼 레이아웃으로 상단 고정 헤더(`소개`, `화면 구성`, `설치`, `업데이트 소식`, `GitHub`, `내려받기`), 히어로(`EVSE · EVCC` 학습 게임 소개 및 현재 IEC 61851-1 `EVSE` 제공·향후 `EVCC` 확장 안내, 최신 버전 배지, 다운로드·GitHub CTA), 간략한 게임 소개(`#overview`, 상세 커리큘럼/로드맵 표 제외), 4대 워크벤치 화면 구성(`#workbench`), 3단계 설치 안내 및 다운로드 카드(`#download`), 만든이 표기 없이 문의 이메일(`mailto:june8193@gmail.com`)과 빠른 링크만 담는 공용 푸터를 구현한다.
- [ ] 4탭 워크벤치 쇼케이스(`도킹 워크벤치`, `2D PCB 테스트베드`, `데이터시트 & 매뉴얼`, `타이틀 홈 & 세이브 관리`)의 탭 전환·캡션 갱신 동작과 `imageSrc` 미지정 시 다크 와이어프레임 플레이스홀더 / `imageSrc` 지정 시 실제 이미지 렌더링 슬롯을 구현하고 단위·컴포넌트 테스트로 검증한다.
