---
name: playtest-charge-craft
description: Charge Craft 플레이테스트, 스테이지 콘텐츠·온보딩 점검, 오답 복구 동선 검증 시 사용.
---

# Charge Craft 블라인드 AI 플레이테스트 (playtest-charge-craft)

소스코드를 모르는 실제 학습자 시선으로 Electron 앱을 조작하고, 매 단계 PNG 스크린샷을 시각적으로 점검한 뒤 5축 콘텐츠·UI 평가 리포트 아티팩트를 작성하는 절차입니다.

---

## 1. 블라인드 서브에이전트 컨텍스트 격리 규칙

플레이테스트는 반드시 **현재 작업 컨텍스트와 분리된 새 서브에이전트**(`invoke_subagent`)로 실행합니다.

- **오직 인게임 정보만 사용**: 플레이테스터 서브에이전트는 `npm run playtest -- observe`, `read_file`로 열람한 `.playtest/` PNG 스크린샷, 그리고 게임 화면에 표시된 텍스트(`StageGoalDialog`, 미션 브리핑, `Docs & Help` / `Reference Manual`, `VerifyFeedbackCard`, `DiagnosticsDrawer`, `UART0`, `Oscilloscope`, `TestbedStage`)만을 근거로 판단하고 플레이합니다.
- **열람 엄금 대상**: 플레이테스터 서브에이전트는 아래 경로의 어떤 파일도 읽거나 검색하지 않습니다.
  - 소스코드 및 테스트: `src/`, `tests/`, `scripts/`
  - 도메인·설계·UI 문서: `docs/`, `GLOSSARY.md`, `README.md`, `CHANGELOG.md`
  - 백로그·스펙·정답 픽스처: `.backlog/`
- **호출 프롬프트 원칙**: 코디네이터가 블라인드 서브에이전트를 기동할 때는 이 스킬 파일(`.agents/skills/playtest-charge-craft/SKILL.md`) 경로, 목표 스테이지 범위(예: `0-1 ~ 1-1`), `--headed` 여부만 전달하며 내부 힌트나 정답 코드를 포함하지 않습니다.

---

## 2. 플레이테스트 CLI 레퍼런스 및 시각 점검 절차

### 사전 조건

프로덕션 번들(`dist/`, `dist-electron/`)이 최신 상태여야 합니다. 빌드가 없거나 오래된 경우, 플레이테스트 시작 전 코디네이터가 `npm run electron:build`를 먼저 실행합니다.

### CLI 명령 레퍼런스

모든 명령은 `npm run playtest -- <command> [options]` 형식으로 실행합니다.

| 명령 | 용도 | 주요 옵션 / 인자 |
| :--- | :--- | :--- |
| `start` | 격리된 Electron 앱 및 로컬 제어 데몬 기동 | `[--seed-stage <id>] [--headed] [--session <name>] [--port <n>]` |
| `observe` | 플레이어 가시 UI 상태·레이아웃 경고 조회 + 스크린샷 캡처 | `[--session <name>]` |
| `click` | CSS/Playwright 셀렉터로 요소 클릭 + 스크린샷 캡처 | `<selector> [--timeout <ms>] [--session <name>]` |
| `hover` | 요소에 마우스 호버 + 스크린샷 캡처 | `<selector> [--timeout <ms>] [--session <name>]` |
| `press` | 키보드 키 입력 + 스크린샷 캡처 | `<key> [--session <name>]` |
| `drag` | 소스 요소에서 타겟 요소로 드래그 + 스크린샷 캡처 | `<sourceSelector> <targetSelector> [--timeout <ms>]` |
| `edit` | 에디터 영역 클릭 후 코드 입력(기본 전체 교체) + 스크린샷 캡처 | `<content> [--file <path>] [--selector <sel>] [--no-clear] [--timeout <ms>]` |
| `stop` | 제어 데몬 및 Electron 프로세스 정상 종료 | `[--session <name>]` |

> [!TIP]
> 긴 C/헤더 코드를 입력할 때는 셸 이스케이프 오류를 피하기 위해 임시 파일(`.playtest/<session>/draft.c` 등)에 작성한 뒤 `--file` 플래그로 전달하세요.

### 멀티모달 PNG 시각 점검 절차

1. `start`는 `initialScreenshotPath`를, 이후 조작 명령(`observe`, `click`, `edit`, `press` 등)은 `screenshotPath`(예: `.playtest/<session>/001-start.png`)를 JSON 응답으로 반환합니다.
2. **화면 전환마다 `read_file`로 `screenshotPath`를 직접 열어 시각 점검**합니다:
   - 텍스트 겹침·잘림, 모달/스포트라이트 말풍선의 타겟 가림 여부
   - 스포트라이트 컷아웃과 실제 하이라이트 대상 좌표 일치 여부
   - `observe` 응답의 `observation.layoutAnomalies`(뷰포트 이탈, `0x0` 크기 요소 등)와 실제 화면의 정합성
   - `TestbedStage` LED·핀·전압·파형·`VerifyFeedbackCard`의 시각적 판독성
3. 플레이테스트가 끝나거나 중간에 중단할 때는 **반드시 `npm run playtest -- stop`을 실행**해 백그라운드 데몬과 Electron 프로세스를 정리합니다.

---

## 3. 스테이지별 플레이 및 초보자 오답 복구 프로토콜

각 스테이지에서 다음 순서를 지킵니다.

1. **진입 및 브리핑 점검 (`observe` + 스크린샷)**
   - 온보딩 스테이지(`0-1` 등)는 스포트라이트 투어 안내를 끝까지 따라가며 말풍선 위치·가시성·진행 동선을 확인합니다.
   - 일반 스테이지에서는 `StageGoalDialog`와 좌측 미션 브리핑만으로 목표와 성공 조건이 자족적으로 이해되는지 기록합니다.
2. **데이터시트 탐색 (`Docs & Help` / `Reference Manual`)**
   - 코드 작성 전, 인게임 문서 탭/검색/딥링크만으로 필요한 레지스터·핀·API 규격을 찾을 수 있는지 확인합니다.
3. **의도적 초보자 오답 1회 제출 (필수)**
   - 정답을 제출하기 전, 해당 스테이지에서 실제 초보자가 흔히 저지를 법한 오답(예: 핀 번호/비트 마스크 착오, 초기화 누락, 루프/조건 실수, 컴파일 오류 등)을 **최소 1회** 의도적으로 입력해 `Verify`를 실행합니다.
   - 실행 후 `observe`와 스크린샷(`read_file`)으로 다음을 확인합니다:
     - `VerifyFeedbackCard`가 실패 원인과 다음 행동을 명확히 안내하는지
     - `DiagnosticsDrawer` / 에디터 인라인 진단이 구체적인지
     - 피드백 내 `Reference Manual` 딥링크나 안내를 따라 오답에서 스스로 복구할 수 있는지
4. **수정 및 최종 클리어 확인**
   - 인게임 피드백과 데이터시트만을 참고해 코드를 수정하고 다시 `Verify`를 실행해 `PASS` 상태와 다음 스테이지 전환을 확인합니다.

---

## 4. 5축 평가 리포트 아티팩트 및 후속 조치 원칙

### 스크린샷 임베드 규칙

리포트 아티팩트(`.md`)에 핵심 `.playtest/<session>/*.png` 스크린샷을 임베드합니다(아티팩트 디렉토리로 복사 후 절대 경로 사용).

### 5축 평가 리포트 템플릿

아티팩트 파일(예: `playtest_report_<stage_range>.md`)에 아래 구조를 포함합니다.

```markdown
# Charge Craft 블라인드 플레이테스트 리포트 (<Stage Range>)

## 1. 세션 요약
- **테스트 범위**: Stage X-Y ~ A-B
- **시드 / 모드**: `--seed-stage ...` / headless 또는 headed
- **완주 결과**: 클리어 여부, 스테이지별 초보자 오답 테스트 요약

## 2. 스테이지별 5축 평가

### Stage X-Y
| 평가 축 | 판정 (Good / Fair / Issue) | 핵심 관찰 |
| :--- | :--- | :--- |
| ① 목표·브리핑 명확성 | ... | ... |
| ② 데이터시트·개념 탐색성 | ... | ... |
| ③ 오답·진단 피드백 유용성 | ... | ... |
| ④ 테스트베드·시각 연출 직관성 | ... | ... |
| ⑤ UI 동선·레이아웃 이슈 | ... | ... |

- **초보자 오답 시나리오 및 복구 검증**: 무엇을 틀렸고, `VerifyFeedbackCard`·진단·데이터시트가 복구를 어떻게 도왔는지 기록
- **핵심 스크린샷**:
  - 브리핑/초기 화면: `![Stage X-Y 초기 화면](<artifact-dir>/...)`
  - 오답 피드백 화면: `![Stage X-Y 오답 피드백](<artifact-dir>/...)`
  - 클리어 화면: `![Stage X-Y 클리어](<artifact-dir>/...)`

## 3. 종합 개선 제안 (승인 대기)
- 발견된 UX/콘텐츠/레이아웃 이슈 목록 (심각도·재현 경로·개선 방향)
```

### 사용자 승인 후 후속 조치 원칙

> [!IMPORTANT]
> **플레이테스트 리포트 작성 후, 사용자의 명시적 승인 없이 게임 소스코드(`src/`), 스테이지 콘텐츠, UI, 또는 `.backlog/` 티켓을 자동으로 수정·생성하지 않습니다.**
> 리포트 아티팩트와 핵심 개선 제안을 사용자에게 보고한 뒤, 어느 항목을 후속 티켓이나 코드 수정으로 진행할지 승인을 요청하고 대기합니다.
