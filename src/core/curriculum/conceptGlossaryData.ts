export type ConceptCategory =
  | '임베디드 기초'
  | 'C & 빌드'
  | '주변장치'
  | '펌웨어 아키텍처'
  | 'EVSE 도메인';

export interface ConceptGlossaryEntry {
  id: string;
  title: string;
  matchPatterns: readonly string[];
  category: ConceptCategory;
  unlockedFromStage: string;
  stageIds: readonly string[];
  shortSummary: string;
  analogy: string;
  inGameContext: string;
  example: string;
  relatedManualSectionId?: string;
}

export const CONCEPT_GLOSSARY: readonly ConceptGlossaryEntry[] = [
  // === Stage 1-1: 즉시 해금 핵심 용어 ===
  {
    id: 'concept-mmio',
    title: 'MMIO (Memory-Mapped I/O)',
    matchPatterns: ['Memory-Mapped I/O', 'MMIO'],
    category: '임베디드 기초',
    unlockedFromStage: '0-1',
    stageIds: ['0-1', '1-1', '1-2', '1-3', '1-4', '1-5', 'ch1-cert'],
    shortSummary: '하드웨어 주변장치의 제어 스위치를 일반 메모리 주소 공간에 배치해 포인터로 읽고 쓰는 방식입니다.',
    analogy: '집 안의 전등 스위치를 별도 리모컨 없이 거실 벽면의 정해진 번호판(주소)에 연결해 둔 것과 같습니다.',
    inGameContext:
      'Virtual MCU에서는 0x4000_0000 이후 주소가 MMIO 영역이며, GPIO·UART0·ADC0·TIM0 등을 포인터 역참조로 제어합니다.',
    example: '*(volatile uint32_t *)0x4000100C = (1u << 1); // 특정 MMIO 주소에 쓰기',
    relatedManualSectionId: 'mcu-memory-map',
  },
  {
    id: 'concept-register',
    title: '레지스터 (Register)',
    matchPatterns: ['레지스터', 'Register'],
    category: '임베디드 기초',
    unlockedFromStage: '0-1',
    stageIds: ['0-1', '1-1', '1-2', '1-3', '1-4', '1-5'],
    shortSummary: 'MCU 내부 주변장치의 설정·상태·입출력을 담당하는 32비트 하드웨어 저장 칸입니다.',
    analogy: '조종석 계기판의 32개 토글 스위치 한 줄과 같아서, 각 비트(칸)마다 켜고 끄는 역할이 정해져 있습니다.',
    inGameContext:
      'DIR(방향), OUT(출력), IN(입력), BSRR(원자적 셋/리셋) 같은 레지스터의 비트 값을 읽거나 써서 보드를 제어합니다.',
    example: 'uint32_t dir = *(volatile uint32_t *)0x40001000;',
    relatedManualSectionId: 'mcu-sys',
  },
  {
    id: 'concept-gpio',
    title: 'GPIO (General-Purpose I/O)',
    matchPatterns: ['GPIO'],
    category: '주변장치',
    unlockedFromStage: '0-1',
    stageIds: ['0-1', '1-1', '1-2', '1-3', 'ch1-cert'],
    shortSummary: '펌웨어가 소프트웨어로 방향(입력/출력)을 정해 디지털 0/1 신호를 주고받는 범용 핀 장치입니다.',
    analogy: '필요에 따라 스피커(출력)로도, 마이크(입력)로도 설정할 수 있는 다용도 신호 단자입니다.',
    inGameContext:
      '0x4000_1000에 매핑된 GPIO로 S2_SWITCH(Pin 0), STATUS_LED(Pin 1), FAULT_LED(Pin 2), INLET_LOCK_CMD(Pin 3)를 출력하고 INLET_LOCK_FB(Pin 8)를 읽습니다.',
    example: 'GPIO_DIR |= (1u << 0); // Pin 0을 출력으로 설정',
    relatedManualSectionId: 'mcu-gpio',
  },
  {
    id: 'concept-bsrr',
    title: 'BSRR (Bit Set/Reset Register)',
    matchPatterns: ['BSRR'],
    category: '주변장치',
    unlockedFromStage: '0-1',
    stageIds: ['0-1', '1-1', '1-2', '1-3', 'ch1-cert'],
    shortSummary: '다른 비트에 영향을 주지 않고 원하는 출력 비트만 한 번의 쓰기로 켜거나(Set) 끄는(Reset) 전용 레지스터입니다.',
    analogy: '여러 버튼이 달린 패널에서 "3번만 켜고 나머지는 건드리지 마"라고 적힌 전용 명령 버튼입니다.',
    inGameContext:
      '하위 16비트(15:0)에 1을 쓰면 해당 핀이 HIGH, 상위 16비트(31:16)에 1을 쓰면 해당 핀이 LOW가 됩니다(0을 쓴 비트는 무시).',
    example: 'GPIO_BSRR = (1u << 1) | (1u << (16 + 2)); // Pin 1 ON, Pin 2 OFF',
    relatedManualSectionId: 'mcu-gpio',
  },
  {
    id: 'concept-rmw',
    title: 'RMW (Read-Modify-Write)',
    matchPatterns: ['RMW', 'Read-Modify-Write'],
    category: '임베디드 기초',
    unlockedFromStage: '0-1',
    stageIds: ['0-1', '1-1', '1-2', '1-3', '2-3'],
    shortSummary: '레지스터 값을 먼저 읽고(Read), 비트를 수정한 뒤(Modify), 다시 써넣는(Write) 3단계 패턴입니다.',
    analogy: '칠판의 기존 체크 표시를 지우지 않으려고 현재 상태를 사진 찍어 보고 원하는 칸만 고쳐 다시 적는 과정입니다.',
    inGameContext:
      'DIR 레지스터처럼 일부 비트만 바꿔야 할 때 `|=`나 `&= ~`로 RMW를 수행합니다. 단, 인터럽트와 겹치면 BSRR이 더 안전합니다.',
    example: 'reg = (reg & ~(1u << 2)) | (1u << 1); // 2번 끄고 1번 켜기',
    relatedManualSectionId: 'c-bitwise',
  },
  {
    id: 'concept-bitmask',
    title: '비트 마스킹 (Bit Masking)',
    matchPatterns: ['비트 마스킹', '비트 마스크', 'Bit Mask'],
    category: 'C & 빌드',
    unlockedFromStage: '0-1',
    stageIds: ['0-1', '1-1', '1-2', '1-3', '1-5'],
    shortSummary: '시프트(`<<`)와 비트 논리 연산(`|`, `&`, `~`)으로 32비트 정수 안의 특정 비트만 골라 읽거나 바꾸는 기법입니다.',
    analogy: '구멍 뚫린 종이 틀(마스크)을 겹쳐서 원하는 숫자 칸만 보이게 가려 읽는 것과 같습니다.',
    inGameContext:
      'Stage 1-1에서 `include/bit_utils.h`의 4개 공용 함수(`reg_set_bit`, `reg_clear_bit`, `reg_write_bit`, `reg_read_bit`)로 추상화하며, `1u << bit`로 bit 31 UB를 방지합니다.',
    example: 'const uint32_t mask = (1u << 8);\nbool is_high = (in_val & mask) != 0u;',
    relatedManualSectionId: 'c-bitwise',
  },
  {
    id: 'concept-volatile',
    title: 'volatile 키워드',
    matchPatterns: ['volatile'],
    category: 'C & 빌드',
    unlockedFromStage: '0-1',
    stageIds: ['0-1', '1-1', '1-2', '1-3', 'b1', '2-3'],
    shortSummary: '컴파일러에게 "이 메모리 값은 외부(하드웨어/ISR)에서 언제든 바뀔 수 있으니 캐시·생략하지 말고 매번 직접 읽고 쓰라"고 알립니다.',
    analogy: '비서에게 "메모해 둔 옛날 숫자를 믿지 말고 매번 창고에 직접 가서 재고를 확인해"라고 지시하는 것입니다.',
    inGameContext:
      'MMIO 포인터 선언 시 `volatile uint32_t *`를 쓰지 않으면 컴파일러가 레지스터 읽기/쓰기를 최적화로 삭제할 수 있습니다.',
    example: 'volatile uint32_t *const reg = (volatile uint32_t *)0x40001008;',
    relatedManualSectionId: 'c-volatile-o2',
  },
  {
    id: 'concept-static-inline',
    title: 'static inline 공용 헤더 함수 (bit_utils.h)',
    matchPatterns: ['static inline', 'bit_utils.h', 'reg_set_bit', 'reg_clear_bit', 'reg_write_bit', 'reg_read_bit'],
    category: 'C & 빌드',
    unlockedFromStage: '1-1',
    stageIds: ['1-1', '1-2', '1-3', '1-4', '1-5'],
    shortSummary: '`static`(현재 `.c` 파일 내부 전용으로 중복 심볼 방지)과 `inline`(호출 대신 본문 치환 힌트)을 조합해 헤더(`.h`) 안에 짧은 공용 함수를 안전하게 정의하는 C 패턴입니다.',
    analogy: '모든 작업장(`.c`)에 공용 공구함 설계도를 비치해 두고, 각 작업장이 자기 전용 사본을 꺼내 써서 서로 충돌하지 않게 만드는 것과 같습니다.',
    inGameContext:
      'Stage 1-1에서 `include/bit_utils.h`에 작성한 `reg_set_bit`, `reg_clear_bit`, `reg_write_bit`, `reg_read_bit`를 이후 스테이지에서도 `#include "bit_utils.h"`로 재사용하며, `#define` 매크로와 달리 타입 검사와 1회 평가가 보장됩니다.',
    example: '#include "bit_utils.h"\nreg_set_bit(&GPIO_DIR, 1u);\nreg_write_bit(&GPIO_OUT, 1u, true);',
    relatedManualSectionId: 'c-static-inline',
  },
  {
    id: 'concept-mcu-h',
    title: 'mcu.h (MCU 헤더)',
    matchPatterns: ['mcu.h'],
    category: 'C & 빌드',
    unlockedFromStage: '0-1',
    stageIds: ['0-1', '1-2', '1-4', '2-1'],
    shortSummary: 'Virtual MCU의 주변장치 구조체와 베이스 주소를 미리 정의해 둔 시스템 제공 헤더 파일입니다.',
    analogy: '건물 각 층의 호실 번호가 적힌 공식 안내판과 같아서, 직접 주소를 외우지 않아도 `GPIO->BSRR`처럼 이름으로 접근하게 해줍니다.',
    inGameContext:
      'Stage 1-2~1-3에서는 주소를 직접 포인터로 다뤄 원리를 익히고, Stage 1-4부터 `#include <mcu.h>`가 해금됩니다.',
    example: '#include <mcu.h>\nGPIO->BSRR = (1u << 1); // 1-4 이후 사용 가능',
    relatedManualSectionId: 'c-build-stage-2',
  },
  {
    id: 'concept-hal',
    title: 'HAL (Hardware Abstraction Layer)',
    matchPatterns: ['HAL'],
    category: '펌웨어 아키텍처',
    unlockedFromStage: '0-1',
    stageIds: ['0-1', '1-2', '2-2', 'ch2-cert'],
    shortSummary: '하드웨어 레지스터 직접 조작을 감싸서 읽기 쉬운 C 함수 인터페이스로 제공하는 계층입니다.',
    analogy: '자동차 엔진 내부 밸브를 직접 돌리는 대신 운전대·페달(추상화된 조작계)만 밟아 운전할 수 있게 만든 구조입니다.',
    inGameContext:
      'Stage 1-2의 `gpio_init_outputs()`부터 시작해 Ch 2에서 `hal_gpio`, `hal_adc`, `hal_tim` 모듈을 쌓아 올립니다.',
    example: 'void hal_gpio_set(uint32_t pin); // 상위 로직은 BSRR 주소를 몰라도 됨',
    relatedManualSectionId: 'c-hal-headers',
  },
  {
    id: 'concept-evse',
    title: 'EVSE (전기차 충전 설비)',
    matchPatterns: ['EVSE'],
    category: 'EVSE 도메인',
    unlockedFromStage: '0-1',
    stageIds: ['0-1', '1-2', '3-2', '4-1', '5-1', 'ch5-cert'],
    shortSummary: '전기차(EV)와 전력망 사이에서 교류(AC) 전력 공급을 안전하게 중개하고 제어하는 충전기 본체입니다.',
    analogy: '단순 멀티탭이 아니라, 차량과 신호를 주고받으며 안전할 때만 전기를 열어주는 지능형 전력 관문입니다.',
    inGameContext:
      'Charge Craft의 최종 목표는 IEC 61851-1 규격을 만족하는 안전한 AC 완속 EVSE 펌웨어를 완성하는 것입니다.',
    example: '// EVSE는 케이블 연결(PP) -> 차량 준비(CP) 확인 후 컨택터를 닫습니다.',
    relatedManualSectionId: 'testbed-1-1',
  },
  {
    id: 'concept-contactor-coil',
    title: 'S2 스위치 (S2_SWITCH)',
    matchPatterns: ['S2 스위치', 'S2_SWITCH', '컨택터 코일', 'CONTACTOR_COIL', '컨택터'],
    category: 'EVSE 도메인',
    unlockedFromStage: '0-1',
    stageIds: ['0-1', '1-2', '1-3', '4-1', '5-1'],
    shortSummary: '차량 인렛 CP 라인에 직렬 연결되어 충전 준비 완료 시 닫아(State B→C) 전력 공급을 요청하는 스위치입니다.',
    analogy: '차량 쪽에서 충전기에게 "이제 전력을 받아도 좋습니다"라고 신호를 보내는 전용 게이트 스위치입니다.',
    inGameContext:
      'GPIO Pin 0(`S2_SWITCH`)에 연결되어 있으며, 초기화 시 반드시 OFF(0)로 안전하게 두고 검증된 조건에서만 ON 합니다.',
    example: 'GPIO_BSRR = (1u << (16 + 0)); // Pin 0 S2_SWITCH 안전 차단(OFF)',
    relatedManualSectionId: 'testbed-1-1',
  },
  {
    id: 'concept-hardfault',
    title: 'HardFault',
    matchPatterns: ['HardFault'],
    category: '임베디드 기초',
    unlockedFromStage: '0-1',
    stageIds: ['0-1', '1-2', '1-3', '2-1', '4-3'],
    shortSummary: '잘못된 메모리 주소 접근이나 권한 위반이 발생했을 때 CPU가 즉시 실행을 중단시키는 치명적 하드웨어 예외입니다.',
    analogy: '건물에서 출입 금지 구역이나 존재하지 않는 층 버튼을 눌렀을 때 즉시 울리는 비상 정지 경보입니다.',
    inGameContext:
      'NULL(0x0) 역참조, Flash 영역에 쓰기, SRAM 코드 실행, 미매핑 MMIO 주소 접근 시 즉시 HardFault가 발생합니다.',
    example: '// (volatile uint32_t *)0x00000000 에 접근 -> 즉시 HardFault 트랩!',
    relatedManualSectionId: 'mcu-memory-map',
  },
  {
    id: 'concept-flash',
    title: 'Flash 메모리',
    matchPatterns: ['Flash'],
    category: '임베디드 기초',
    unlockedFromStage: '0-1',
    stageIds: ['0-1', '1-2', 'b2'],
    shortSummary: '전원이 꺼져도 펌웨어 기계어 코드와 상수가 지워지지 않고 저장되는 비휘발성 읽기/실행(R-X) 메모리입니다.',
    analogy: '인쇄된 책처럼 전원이 꺼져도 내용이 남지만, 실행 중에 마음대로 연필로 고쳐 쓸 수는 없는 공간입니다.',
    inGameContext:
      'Virtual MCU에서는 `0x0800_0000 ~ 0x0803_FFFF`(256 KB)에 배치되며, 쓰기를 시도하면 HardFault가 발생합니다.',
    example: '// .text(코드)와 .rodata(const 상수) 섹션이 Flash에 배치됩니다.',
    relatedManualSectionId: 'mcu-memory-map',
  },
  {
    id: 'concept-sram',
    title: 'SRAM',
    matchPatterns: ['SRAM'],
    category: '임베디드 기초',
    unlockedFromStage: '0-1',
    stageIds: ['0-1', '1-2', 'b2'],
    shortSummary: '펌웨어 실행 중 전역 변수·스택·버퍼가 올라가는 고속 읽기/쓰기(RW-) 휘발성 메모리입니다.',
    analogy: '작업할 때 임시로 숫자를 적고 지우는 책상 위 연습장입니다(명령어 실행은 불가).',
    inGameContext:
      'Virtual MCU에서는 `0x2000_0000 ~ 0x2000_FFFF`(64 KB)이며, 너무 큰 배열을 잡으면 링크 단계에서 RAM Overflow가 납니다.',
    example: '// .data, .bss, 스택 영역이 64 KB SRAM 안에 들어가야 합니다.',
    relatedManualSectionId: 'mcu-memory-map',
  },

  // === Stage 1-3 ~ 1-5 ===
  {
    id: 'concept-polling',
    title: '폴링 (Polling)',
    matchPatterns: ['폴링', 'Polling'],
    category: '펌웨어 아키텍처',
    unlockedFromStage: '1-3',
    stageIds: ['1-3', '1-4', '1-5'],
    shortSummary: 'CPU가 상태 레지스터의 비트 변화를 반복문으로 주기적으로 확인하며 준비될 때까지 기다리는 방식입니다.',
    analogy: '택배가 왔는지 현관문을 몇 초마다 직접 열어 확인하는 것과 같습니다.',
    inGameContext:
      'UART0 `TX_READY` 대기나 ADC0 `EOC`(변환 완료) 플래그 대기에 폴링을 사용합니다. 2-3부터는 인터럽트와 비교하게 됩니다.',
    example: 'while ((ADC0->SR & (1u << 0)) == 0u) { /* EOC 대기 */ }',
    relatedManualSectionId: 'mcu-uart0',
  },
  {
    id: 'concept-aux',
    title: '인렛 잠금 피드백 (INLET_LOCK_FB)',
    matchPatterns: ['INLET_LOCK_FB', '인렛 잠금 피드백', 'AUX 접점', 'CONTACTOR_AUX', 'AUX'],
    category: 'EVSE 도메인',
    unlockedFromStage: '1-3',
    stageIds: ['1-3', '4-1'],
    shortSummary: '인렛 잠금 액추에이터(Pin 3 INLET_LOCK_CMD)에 명령을 내린 뒤 실제로 커넥터가 잠겼는지 되돌려 알려주는 피드백 입력입니다.',
    analogy: '문 잠금 버튼을 누른 뒤 실제로 문이 잠겼는지 확인해 주는 잠금 감지 센서입니다.',
    inGameContext:
      'GPIO IN(Pin 8)으로 읽으며, 잠금 명령 후 피드백이 올라오지 않으면 구속(Stall) 결함으로 판정해 충전을 차단하는 데 씁니다.',
    example: 'bool aux_closed = ((*(volatile uint32_t *)0x40001008) & (1u << 8)) != 0u;',
    relatedManualSectionId: 'mcu-gpio',
  },
  {
    id: 'concept-uart0',
    title: 'UART0 (시리얼 콘솔)',
    matchPatterns: ['UART0', 'UART'],
    category: '주변장치',
    unlockedFromStage: '1-4',
    stageIds: ['1-4', 'ch1-cert'],
    shortSummary: '1바이트씩 문자 데이터를 직렬로 송수신해 디버깅 로그나 상태를 출력하는 통신 주변장치입니다.',
    analogy: '보드 내부 상태를 PC 화면의 채팅창으로 한 글자씩 타자 쳐서 보내주는 전신기입니다.',
    inGameContext:
      '0x4000_2000에 매핑되어 있으며, Baud Rate 설정 후 `SR.TX_READY`를 확인하고 `TXDATA`에 바이트를 쓰면 드로어의 UART0 탭에 출력됩니다.',
    example: 'while ((UART0->SR & (1u << 0)) == 0u) {}\nUART0->TXDATA = (uint32_t)ch;',
    relatedManualSectionId: 'mcu-uart0',
  },
  {
    id: 'concept-header-guard',
    title: '헤더 가드 (#ifndef / #define)',
    matchPatterns: ['헤더 가드', '#ifndef'],
    category: 'C & 빌드',
    unlockedFromStage: '1-4',
    stageIds: ['1-4', '2-1', '2-2'],
    shortSummary: '같은 헤더 파일이 여러 번 `#include` 되어도 내용이 단 한 번만 포함되도록 막는 전처리기 매크로 패턴입니다.',
    analogy: '출입 명부에 이미 도장이 찍혀 있으면 중복 입장을 건너뛰게 하는 방문 확인 스탬프입니다.',
    inGameContext:
      '헤더 가드가 없으면 구조체/함수 선언이 중복 정의되어 컴파일 에러가 발생합니다.',
    example: '#ifndef MY_MODULE_H\n#define MY_MODULE_H\n/* declarations */\n#endif',
    relatedManualSectionId: 'c-header-guards',
  },
  {
    id: 'concept-adc0',
    title: 'ADC0 (아날로그-디지털 변환기)',
    matchPatterns: ['ADC0', 'ADC'],
    category: '주변장치',
    unlockedFromStage: '1-5',
    stageIds: ['1-5', '2-4', '3-2', '3-3'],
    shortSummary: '연속적인 아날로그 전압(mV)을 12비트 정수(0~4095)로 변환해 MCU가 계산할 수 있게 해주는 장치입니다.',
    analogy: '바늘 온도계의 눈금을 디지털 숫자(예: 0~4095단계)로 읽어 들이는 전자 저울입니다.',
    inGameContext:
      'CH0(CP 전압)과 CH1(PP 전압) 등을 12비트 원시값으로 읽은 뒤 선형 공식으로 실제 mV 단위로 환산합니다.',
    example: 'uint32_t raw = ADC0->DR & 0xFFFu; // 하위 12비트 추출',
    relatedManualSectionId: 'mcu-adc0',
  },
  {
    id: 'concept-cp-pp',
    title: 'CP / PP 신호 (IEC 61851-1)',
    matchPatterns: ['CP/PP', 'Control Pilot', 'Proximity Pilot'],
    category: 'EVSE 도메인',
    unlockedFromStage: '1-5',
    stageIds: ['1-5', '3-2', '3-3', 'ch3-cert'],
    shortSummary: 'CP는 차량 상태·최대 전류를 협상하는 파일럿 신호, PP는 충전 케이블의 물리 연결과 정격 전류를 알리는 신호입니다.',
    analogy: 'PP는 "이 호스가 몇 리터까지 버티는 호스인가"를 알려주는 규격 태그이고, CP는 차량과 주고받는 무전기입니다.',
    inGameContext:
      'CP(+12V/+9V/+6V/-12V)로 EV 상태(A/B/C/F)를 판별하고, PP 저항에 따른 전압으로 케이블 허용 전류(13A~63A)를 제한합니다.',
    example: '// min(EVSE_MAX_32A, cable_pp_limit_A) 로 최종 전류 한도 결정',
    relatedManualSectionId: 'iec-cp-states',
  },

  // === Ch 2: C & Build + TIM0/IRQ ===
  {
    id: 'concept-split-compile',
    title: '분할 컴파일 & 링킹 (.c → .o → .elf)',
    matchPatterns: ['분할 컴파일', '링킹'],
    category: 'C & 빌드',
    unlockedFromStage: '2-2',
    stageIds: ['2-2', '3-1', 'ch2-cert'],
    shortSummary: '각 `.c` 파일을 독립된 오브젝트(`.o`)로 컴파일한 뒤 링커가 심볼(`T`/`U`)을 연결해 하나의 `.elf` 실행 파일로 묶는 과정입니다.',
    analogy: '여러 팀이 각자 부품(`.o`)을 만든 뒤 최종 조립 공장(링커)에서 배선을 연결해 완성품(`.elf`)을 만드는 것과 같습니다.',
    inGameContext:
      '정의되지 않은 심볼(`U`)이 남거나 같은 전역 심볼(`T`)이 두 번 정의되면 링크 에러가 발생합니다.',
    example: '// main.c -> main.o, hal.c -> hal.o  ==>  ld.lld -> firmware.elf',
    relatedManualSectionId: 'c-hal-headers',
  },
  {
    id: 'concept-extern-static',
    title: 'extern / static (링크 가시성)',
    matchPatterns: ['extern', 'static'],
    category: 'C & 빌드',
    unlockedFromStage: '2-2',
    stageIds: ['2-2', '3-1'],
    shortSummary: '`extern`은 다른 `.c` 파일에 정의된 심볼을 참조하겠다고 선언하고, `static`은 현재 `.c` 파일 내부로만 가시성을 제한합니다.',
    analogy: '`extern`은 "옆 부서 담당자 내선 번호", `static`은 "우리 팀 내부 전용 메모"입니다.',
    inGameContext:
      '`.h` 파일에 변수 정의를 쓰면 다중 정의 에러가 나므로, 헤더에는 `extern` 선언만 두고 한 `.c` 파일에 실체를 정의합니다.',
    example: 'static uint32_t internal_cnt = 0; // 이 .c 파일 밖에서는 안 보임',
    relatedManualSectionId: 'c-hal-headers',
  },
  {
    id: 'concept-tim0-pwm',
    title: 'TIM0 & PWM (펄스 폭 변조)',
    matchPatterns: ['TIM0', 'PWM'],
    category: '주변장치',
    unlockedFromStage: '2-3',
    stageIds: ['2-3', '2-4', '3-1', '3-2'],
    shortSummary: '타이머(TIM0)의 주기(ARR)와 비교값(CCR)을 이용해 일정 주파수 사각파의 ON 비율(듀티 사이클)을 조절하는 기술입니다.',
    analogy: '1초에 1,000번 전등을 껐다 켰다 하면서 켜진 시간 비율로 밝기(전달 정보)를 조절하는 것과 같습니다.',
    inGameContext:
      'IEC 61851-1에서 EVSE는 1 kHz PWM 듀티 사이클로 차량에 허용 충전 전류(예: 53.3% → 32A)를 전달합니다.',
    example: '// ARR=999(1 kHz), CCR=500 -> 50% Duty PWM 출력',
    relatedManualSectionId: 'mcu-tim0',
  },
  {
    id: 'concept-interrupt-isr',
    title: '인터럽트 & ISR (Interrupt Service Routine)',
    matchPatterns: ['인터럽트', 'ISR'],
    category: '펌웨어 아키텍처',
    unlockedFromStage: '2-3',
    stageIds: ['2-3', '2-4', '4-2', '5-1'],
    shortSummary: '하드웨어 이벤트가 발생했을 때 현재 실행을 잠시 멈추고 지정된 핸들러 함수(ISR)를 즉시 실행한 뒤 복귀하는 메커니즘입니다.',
    analogy: '책을 읽다가(메인 루프) 초인종(하드웨어 이벤트)이 울리면 잠깐 문을 열어주고(ISR) 다시 읽던 줄로 돌아오는 것입니다.',
    inGameContext:
      'IRQ_CTRL에서 인터럽트를 허용하고 ISR 내부에서 RW1C 플래그를 클리어하지 않으면 인터럽트가 무한 재진입합니다.',
    example: 'void ISR_TIM0(void) { TIM0->SR = 1u; /* RW1C 클리어 */ }',
    relatedManualSectionId: 'mcu-irq-ctrl',
  },

  // === Ch 3 ===
  {
    id: 'concept-makefile',
    title: 'Makefile (SSOT)',
    matchPatterns: ['Makefile'],
    category: 'C & 빌드',
    unlockedFromStage: '3-1',
    stageIds: ['3-1', 'b2', '4-1'],
    shortSummary: '소스 파일 의존성과 빌드 규칙(타겟, 플래그, 링크 순서)을 단 하나의 진실 공급원(SSOT)으로 기술한 빌드 스크립트입니다.',
    analogy: '요리 순서와 재료 의존 관계가 적힌 표준 레시피여서, 바뀐 재료만 다시 손질해 효율적으로 요리하게 해줍니다.',
    inGameContext:
      'Ch 3부터는 UI 체크박스가 아닌 `Makefile`이 빌드의 기준(SSOT)이 되며, 헤더 의존성이 빠지면 Stale `.o` 버그가 납니다.',
    example: 'build/main.o: src/main.c include/hal.h\n\t$(CC) $(CFLAGS) -c $< -o $@',
    relatedManualSectionId: 'c-make-ssot',
  },

  // === Ch 4 ===
  {
    id: 'concept-fault-latch',
    title: 'Fault Latch (폴트 래치)',
    matchPatterns: ['Fault Latch', '폴트 래치'],
    category: 'EVSE 도메인',
    unlockedFromStage: '4-1',
    stageIds: ['4-1', '4-2', '4-3', 'ch4-cert', '5-1'],
    shortSummary: '치명적 안전 결함(릴레이 융착, RCD 누전 등) 감지 시 컨택터를 차단하고 전원 리셋 전까지 재충전을 영구 잠그는 보호 상태입니다.',
    analogy: '누전 차단기가 한 번 내려가면 사용자가 직접 점검 후 레버를 다시 올리기 전까지 절대 켜지지 않는 것과 같습니다.',
    inGameContext:
      'Fault Latch 상태에서는 CP를 `-12V`(State F)로 유지하고, 케이블을 뺐다 꽂아도 재충전이 시작되지 않아야 합니다.',
    example: 'if (fault_latched) { contactor_off(); cp_set_state_f(); }',
    relatedManualSectionId: 'iec-fault-latch',
  },
  {
    id: 'concept-exti',
    title: 'EXTI (외부 인터럽트)',
    matchPatterns: ['EXTI'],
    category: '주변장치',
    unlockedFromStage: '4-2',
    stageIds: ['4-2', 'ch4-cert'],
    shortSummary: '외부 핀의 급격한 엣지(상승/하강) 변화를 즉각 감지해 폴링 주기보다 훨씬 빠르게 ISR을 호출하는 장치입니다.',
    analogy: '정기 순찰(폴링)을 기다리지 않고 비상 벨이 눌리는 순간 즉시 경비실에 울리는 직통 알람입니다.',
    inGameContext:
      'RCD 누전 트립 같은 긴급 안전 신호를 100 ms 이내에 즉각 차단하기 위해 EXTI를 사용합니다.',
    example: 'EXTI->SR = (1u << 0); // EXTI Pending 비트 RW1C 클리어',
    relatedManualSectionId: 'mcu-exti',
  },
  {
    id: 'concept-wdt',
    title: 'WDT (워치독 타이머)',
    matchPatterns: ['WDT', '워치독'],
    category: '주변장치',
    unlockedFromStage: '4-3',
    stageIds: ['4-3', 'ch4-cert', '5-1', 'ch5-cert'],
    shortSummary: '펌웨어가 무한 루프나 행(Hang)에 빠져 주기적으로 타이머를 갱신(Kick/Feed)하지 못하면 MCU를 강제 리셋하는 안전 타이머입니다.',
    analogy: '기차 기관사가 일정 시간마다 버튼을 누르지 않으면 자동으로 비상 정지시키는 데드맨 스위치입니다.',
    inGameContext:
      '정상 루프에서 키 시퀀스로 WDT를 Feed하고, 리셋 후 `SYS->RST_SR`의 `WDT_FLAG`를 확인해 안전 복구합니다.',
    example: 'WDT->KR = 0xAAAAu; // Watchdog 카운터 리로드(Feed)',
    relatedManualSectionId: 'mcu-wdt',
  },
  {
    id: 'concept-soft-float',
    title: 'Soft-Float (소프트웨어 부동소수점)',
    matchPatterns: ['Soft-Float', '소프트 플로트'],
    category: 'C & 빌드',
    unlockedFromStage: '1-5',
    stageIds: ['1-5', '2-2', 'b3'],
    shortSummary: '하드웨어 FPU가 없는 MCU에서 실수 사칙연산·변환을 정수 명령어 조합 라이브러리(__addsf3, __muldf3 등)로 에뮬레이션하는 방식입니다.',
    analogy: '전용 공학용 계산기 없이 종이와 연필(정수 덧셈·시프트)로 소수점 곱셈을 일일이 계산하는 것과 같습니다.',
    inGameContext:
      '기본 -march=rv32im(NXP S32K11x급)에서는 float/double 모두 Soft-Float로 실행되어 사이클과 Flash(.text)가 크게 증가합니다.',
    example: '// .o 심볼 테이블에서 __mulsf3 / __muldf3 [Soft-Float] 배지 확인',
    relatedManualSectionId: 'c-fpu-guide',
  },
  {
    id: 'concept-rv32f',
    title: '단정밀도 FPU (RV32F)',
    matchPatterns: ['RV32F', '단정밀도 FPU', 'HW FPU'],
    category: '임베디드 기초',
    unlockedFromStage: '2-2',
    stageIds: ['2-2', 'b3'],
    shortSummary: '32비트 float 전용 부동소수점 레지스터(f0~f31)와 1사이클 하드웨어 연산 명령어(fadd.s, fmul.s 등)를 제공하는 하드웨어 가속기입니다.',
    analogy: '소수점 전용 암산 칩이 내장되어 32비트 실수 계산을 한 번에 처리하는 고속 계산기입니다.',
    inGameContext:
      '-march=rv32imf(NXP S32K14x/31x급)를 켜면 float 연산은 1사이클 HW FPU를 타지만, double(64-bit)은 여전히 Soft-Float로 폴백됩니다.',
    example: 'CFLAGS += -march=rv32imf -mabi=ilp32',
    relatedManualSectionId: 'c-fpu-guide',
  },
  {
    id: 'concept-double-promotion',
    title: 'double 암묵적 승격 (-Wdouble-promotion)',
    matchPatterns: ['double 암묵적 승격', 'double 승격', '-Wdouble-promotion'],
    category: 'C & 빌드',
    unlockedFromStage: '2-2',
    stageIds: ['2-2', 'b3'],
    shortSummary: 'f 접미사가 없는 실수 리터럴(예: 0.85)과 float 변수를 함께 연산할 때 C 승격 규칙으로 인해 float가 64비트 double로 변환되는 현상입니다.',
    analogy: '고속도로(단정밀도 FPU)를 달리다 톨게이트(double 리터럴)를 만나 일반 국도(Soft-Float)로 우회하는 병목입니다.',
    inGameContext:
      '단정밀도 FPU 환경에서 성능 급락의 주원인이며, -Wdouble-promotion 컴파일 플래그로 즉시 탐지할 수 있습니다.',
    example: 'float y = x * 0.85f; // f 접미사로 double 승격 방지',
    relatedManualSectionId: 'c-fpu-guide',
  },
  {
    id: 'concept-fpu-isr-stacking',
    title: 'FPU 활성화 & ISR Stacking (CPACR / mstatus.FS)',
    matchPatterns: ['ISR Stacking', 'mstatus.FS', 'CPACR'],
    category: '펌웨어 아키텍처',
    unlockedFromStage: 'b3',
    stageIds: ['b3'],
    shortSummary: '부팅 시 FPU 전원을 켜고(CPACR/mstatus.FS), 선점형 인터럽트 진입·복귀 시 실수 레지스터(ft0~ft11, fa0~fa7, fcsr)를 스택에 대피·복원하는 과정입니다.',
    analogy: '요리사가 비상 전화(ISR)를 받으러 갈 때 쓰던 계량컵(f0~f31)을 따로 치워두고 돌아와 이어 쓰는 것과 같습니다.',
    inGameContext:
      '-march=rv32imf 빌드 시 스타트업(crt0)이 mstatus.FS 초기화와 21워드(84B) FP 문맥 저장·복원을 자동으로 수행합니다.',
    example: 'csrrsi t0, mstatus, 0x2000 // mstatus.FS = Initial',
    relatedManualSectionId: 'c-fpu-guide',
  },
  {
    id: 'concept-nan-safety',
    title: 'NaN (Not a Number) 안전 한계',
    matchPatterns: ['NaN'],
    category: 'EVSE 도메인',
    unlockedFromStage: 'b3',
    stageIds: ['b3'],
    shortSummary: '0/0이나 잘못된 실수 연산 결과로 생성되는 특수 값으로, 모든 크기 비교(<, >, ==)가 항상 거짓(false)을 반환합니다.',
    analogy: '고장 난 온도계가 "측정 불가"를 반환했는데, "온도 > 85°C인가?"라는 질문에 "아니오"라고 답해 경보가 울리지 않는 위험한 상황입니다.',
    inGameContext:
      '과전류/과온도 안전 차단 조건에 NaN이 유입되면 비교문이 거짓이 되어 차단을 우회할 수 있으므로 !isfinite(x) 가드나 정수 비교가 필수입니다.',
    example: 'if (!isfinite(val) || val > LIMIT_F) { trip_fault(); }',
    relatedManualSectionId: 'c-fpu-guide',
  },

  // === Ch 5 ===
  {
    id: 'concept-fsm',
    title: '상태 머신 (FSM)',
    matchPatterns: ['상태 머신', 'FSM'],
    category: '펌웨어 아키텍처',
    unlockedFromStage: '5-1',
    stageIds: ['5-1', 'ch5-cert'],
    shortSummary: '시스템이 가질 수 있는 유한한 상태(State)와 입력 이벤트에 따른 전이(Transition) 규칙을 명확히 모델링한 구조입니다.',
    analogy: '신호등이나 자판기처럼 현재 상태와 들어온 동전/버튼에 따라 다음 동작이 100% 결정되는 순서도입니다.',
    inGameContext:
      'State A(대기) → B(연결) → C(충전) ↔ B → F(고장) 전이를 단일 통합 상태 머신으로 구현해 Ch 5 최종 인증을 통과합니다.',
    example: 'switch (evse_state) { case EVSE_STATE_A: ... break; }',
    relatedManualSectionId: 'iec-evse-state-machine',
  },
];
