---
name: playtest-charge-craft
description: 블라인드 AI 플레이테스트 실행, 스테이지 콘텐츠·온보딩·오답 복구 동선 점검, 스테이지 구현·수정 후 인게임 자족성 검증 시 사용.
---

# 블라인드 AI 플레이테스트 (`playtest-charge-craft`)

소스코드를 모르는 실제 학습자 시선으로 Electron 앱을 조작하고, 매 단계 PNG 스크린샷을 시각적으로 점검한 뒤 **인게임 자족(Zero-Outside-Knowledge)** 감사와 6축 콘텐츠·UI 평가 리포트 아티팩트를 작성하는 절차입니다.

---

## 1. 코디네이터 호출 및 블라인드 격리 규칙

- **사전 빌드 최신화**: 프로덕션 번들(`dist/`, `dist-electron/`)이 없거나 오래된 경우, 플레이테스트 시작 전 코디네이터가 `npm run electron:build`를 먼저 실행한다.
- **컨텍스트 분리**: 플레이테스트는 반드시 현재 작업 컨텍스트와 분리된 새 서브에이전트(`invoke_subagent`)로 실행한다. 코디네이터는 이 스킬 파일 경로(`.agents/skills/playtest-charge-craft/SKILL.md`), 목표 스테이지 범위(예: `0-1 ~ 1-1`), `--headed` 여부만 전달하며 내부 힌트나 정답 코드를 포함하지 않는다.
- **오직 인게임 정보만 사용**: 플레이테스터 서브에이전트는 `npm run playtest -- observe`, `read_file`로 열람한 `.playtest/` PNG 스크린샷, 그리고 게임 화면에 표시된 텍스트(`StageGoalDialog`, 미션 브리핑, `Docs & Help` / `Reference Manual`, `VerifyFeedbackCard`, `DiagnosticsDrawer`, `UART0`, `Oscilloscope`, `TestbedStage`)만을 근거로 판단하고 플레이한다.
- **열람 엄금 대상**: 플레이테스터 서브에이전트는 아래 경로의 어떤 파일도 읽거나 검색하지 않는다:
  - 소스코드 및 테스트: `src/`, `tests/`, `scripts/`
  - 도메인·설계·UI 문서: `docs/`, `GLOSSARY.md`, `README.md`, `CHANGELOG.md`
  - 백로그·스펙·정답 픽스처: `.backlog/`

---

## 2. 플레이테스트 CLI 및 멀티모달 시각 점검

전체 명령어(`start`, `observe`, `click`, `hover`, `press`, `drag`, `edit`, `stop`)와 상세 플래그는 인자 없이 `npm run playtest`를 실행해 확인한다. 운영 시 아래 규칙을 따른다:

1. **세션 시작**: `npm run playtest -- start --seed-stage <id>`로 격리된 Electron 앱을 기동한다(`--headed`, `--session <name>` 선택).
2. **긴 코드 입력**: C/헤더 코드는 셸 이스케이프 오류를 피하기 위해 임시 파일(`.playtest/<session>/draft.c` 등)에 작성한 뒤 `edit --file <path>`로 전달한다.
3. **매 화면 전환 PNG 시각 점검**: `start`의 `initialScreenshotPath` 및 각 조작 명령의 `screenshotPath`를 **매번 `read_file`로 직접 열어** 아래 항목을 점검한다:
   - 텍스트 겹침·잘림, 모달/스포트라이트 말풍선의 타겟 가림 여부
   - 스포트라이트 컷아웃과 실제 하이라이트 대상 좌표 일치 여부
   - `observe` 응답의 `observation.layoutAnomalies`와 실제 화면의 정합성
   - `TestbedStage` LED·핀·전압·파형·`VerifyFeedbackCard`의 시각적 판독성
4. **프로세스 정리**: 플레이테스트가 끝나거나 중간에 중단할 때는 **반드시 `npm run playtest -- stop`을 실행**해 백그라운드 데몬과 Electron 프로세스를 정리한다.

---

## 3. 스테이지별 플레이 및 인게임 자족(Zero-Outside-Knowledge) 검증

각 스테이지에서 아래 4단계를 순서대로 수행한다.

1. **진입 및 브리핑 점검 (`observe` + 스크린샷)**
   - 플레이테스터는 자신이 해당 통신·충전 표준과 Virtual MCU 규격을 **오늘 처음 보는 학습자**라고 가정하고 플레이한다.
   - 온보딩 스테이지(`0-1` 등)는 스포트라이트 투어 안내를 끝까지 따라가며 말풍선 위치·가시성·진행 동선을 확인한다.
   - 일반 스테이지에서는 `StageGoalDialog`와 좌측 미션 브리핑만으로 목표와 성공 조건이 자족적으로 이해되는지 기록한다.
2. **데이터시트 탐색 & 인게임 자족(Zero-Outside-Knowledge) 감사**
   - 코드 작성 전, 인게임 문서 탭/검색/딥링크만으로 필요한 레지스터·핀·패킷 오프셋·상수·엔디안 규칙·API 규격을 찾을 수 있는지 확인한다.
   - **1:1 근거 대조**: 정답 코드에 사용한 모든 레지스터·패킷 오프셋·상수(EtherType/CAN ID/MMTYPE 등)·엔디안 규칙·환산 공식·타이머 임계값·상태 전이 조건마다 인게임 화면(`Briefing`, `Reference Manual`, `Concepts & Help`, `VerifyFeedbackCard`) 내 출처를 1:1 기록한다.
   - 인게임 문서에 명시되지 않은 사전학습 외부 표준 지식이나 추측에 의존해야만 클리어할 수 있었다면, `Verify`가 `PASS`되더라도 **`Issue (인게임 자족 결함 — 사전지식 의존)`**으로 판정한다.
3. **의도적 초보자 오답 1회 제출 (필수)**
   - 정답 제출 전, 실제 초보자가 흔히 저지를 법한 오답(핀 번호/비트 마스크 착오, 초기화 누락, 루프/조건 실수, 컴파일 오류 등)을 **최소 1회** 입력해 `Verify`를 실행한다.
   - `observe`와 스크린샷으로 `VerifyFeedbackCard`의 원인·다음 행동 안내, `DiagnosticsDrawer` / 인라인 진단 구체성, `Reference Manual` 딥링크를 통한 자가 복구 가능 여부를 확인한다.
4. **수정 및 최종 클리어 확인**
   - 인게임 피드백과 데이터시트만을 참고해 코드를 수정하고 다시 `Verify`를 실행해 `PASS` 상태와 다음 스테이지 전환을 확인한다.

---

## 4. 6축 평가 리포트 및 완료 조건

- 리포트 아티팩트(예: `playtest_report_<stage_range>.md`)는 [`REPORT-TEMPLATE.md`](REPORT-TEMPLATE.md) 양식을 따라 작성한다.
- 핵심 `.playtest/<session>/*.png` 스크린샷을 아티팩트 디렉토리로 복사한 뒤 절대 경로로 임베드한다.

> [!IMPORTANT]
> **플레이테스트 리포트 작성 후, 사용자의 명시적 승인 없이 게임 소스코드(`src/`), 스테이지 콘텐츠, UI, 또는 `.backlog/` 티켓을 자동으로 수정·생성하지 않습니다.**
> 리포트 아티팩트와 핵심 개선 제안을 사용자에게 보고한 뒤, 어느 항목을 후속 티켓이나 코드 수정으로 진행할지 승인을 요청하고 대기합니다.

**완료 조건**: 목표 범위의 모든 스테이지에 대해 ① 초기·오답·클리어 PNG 스크린샷 `read_file` 시각 점검, ② `인게임 자족(Zero-Outside-Knowledge)` 1:1 근거 대조표 작성, ③ 의도적 초보자 오답 1회 제출 및 복구 확인, ④ `npm run playtest -- stop` 프로세스 정리, ⑤ 리포트 아티팩트 보고 후 턴을 종료하고 사용자 승인을 대기함.
