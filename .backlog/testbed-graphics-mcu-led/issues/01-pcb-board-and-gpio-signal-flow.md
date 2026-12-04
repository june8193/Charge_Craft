# 01 — Stage 1-1 PCB 그래픽 보드 및 Mode A 신호 흐름·Hi-Z 표시

**Spec:** [spec.md](../spec.md)

**What to build:** 향후 챕터 확장 슬롯을 갖춘 순수 보드 뷰모델과 2D 탑다운 인라인 SVG PCB 그래픽 보드(중앙 RV32IM MCU, STATUS LED Pin 1, FAULT LED Pin 2, 접점 개폐 애니메이션이 있는 CONTACTOR COIL Pin 0, AUX SW Pin 8, 45° 구리 트레이스)를 기존 4개 LED/IO 카드 상단에 병행 배치하고, 방향성 전류 흐름·`LOW→HIGH` 전환 단발 펄스·`GPIO_DIR=0 && GPIO_OUT=1` Hi-Z 경고·LED 글로우를 구현한다.

**Blocked by:** None — can start immediately

**Status:** ready-for-agent

- [ ] `TestbedStage` 공개 컴포넌트 심을 통해 Stage 1-1 그래픽 보드가 기존 4개 LED/IO 카드 상단에 함께 렌더링되고, 기존 카드의 `data-testid`와 `data-on` 동작이 그대로 유지됨을 검증한다.
- [ ] `GPIO_DIR`과 `GPIO_OUT`/`GPIO_IN` 상태에 따라 각 핀 트레이스가 `'low'`, `'driven'`, `'hiz'`로 구분되며, 출력 핀은 `MCU → 부품`, 입력 핀(`Pin 8`)은 `AUX SW → MCU` 방향성 흐름을 표시함을 검증한다.
- [ ] 출력 핀이 `LOW → HIGH`로 전환될 때 해당 트레이스 위에 단발 이동 펄스가 트리거되고, `STATUS`/`FAULT` LED 글로우 및 `CONTACTOR COIL` 접점 상태(`OPEN`/`CLOSED`)가 반영됨을 검증한다.
- [ ] `GPIO_DIR=0` 상태에서 `GPIO_OUT=1`이 기록되면 해당 핀이 Hi-Z 경고 상태로 표시되고 LED/코일은 구동되지 않음을 검증한다.
- [ ] `240px ~ 520px` 사이드바 폭 범위에서 SVG 보드가 비율 깨짐 없이 반응형으로 표시되고 확장 슬롯 영역이 포함되어 있음을 확인한다.
