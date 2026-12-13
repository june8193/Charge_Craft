# 03 — CAN0 CAN-FD 64B 주변장치(ISR_CAN0), 4-1 및 CAN-FD 모니터 탭 개통

**Spec:** [spec.md](../spec.md)

**What to build:** Virtual MCU에 `CAN0 (0x4000_8000)` CAN-FD 64B 컨트롤러(DLC `0..15`→`0..64B`, `FDF`/`BRS`, 4뱅크 ID 마스크 필터, TX/RX FIFO, Bus-Off/에러 플래그, `IRQ_NUM_CAN0 = 3` / `ISR_CAN0`)와 읽기 전용 `<mcu.h>` 구조체를 추가하고, `4-1(CAN0 컨트롤러 개통 & ID 마스크 필터/FIFO)` 커리큘럼·데이터시트·검증 시나리오·골든 시드 및 하단 드로어의 **CAN-FD / E2E 모니터 탭**까지 E2E로 연결한다.

**Blocked by:** `02-evcc-inlet-tim0-ic-and-ch3-stages`

**Status:** ready-for-agent

- [ ] `CAN0 (0x4000_8000)` MMIO 주변장치를 `PERIPHERAL_WINDOW_SIZE`(`0x100`) 이내에 구현해 ISO 11898-1:2015 DLC 매핑(`0..8→0..8B`, `9→12B`, `10→16B`, `11→20B`, `12→24B`, `13→32B`, `14→48B`, `15→64B`), `FDF`/`BRS`, 4뱅크 ID 마스크 필터, TX/RX FIFO, Bus-Off/에러 카운터 및 `IRQ_NUM_CAN0 = 3`(`crt0` 약한 심볼 `ISR_CAN0`)을 제공한다
- [ ] 읽기 전용 `<mcu.h>`에 `CAN0` 구조체·상수를 노출하고(플레이어 `can.h/.c`는 자율 작성), `Watch & MMIO` 패널에서 `CAN0` 레지스터를 관측할 수 있다
- [ ] `4-1` 커리큘럼·`Reference Manual`(`CAN0` 데이터시트 + DLC 표)·`Concepts & Help`·물리/버스 검증 시나리오(Heartbeat 수신/응답, 비매칭 ID 폭주 필터링, TX FIFO Full & Bus-Off 감지)·골든 시드를 완결한다
- [ ] 하단 `DiagnosticsDrawer`에 **CAN-FD / E2E 모니터 탭**(타임스탬프, 방향, CAN ID, DLC, `FDF`/`BRS`, Raw Hex 페이로드)을 추가하고 관련 시뮬레이션·UI 테스트를 통과한다
