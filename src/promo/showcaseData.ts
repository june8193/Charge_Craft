export type ShowcaseTabId = 'workbench' | 'testbed' | 'manual' | 'home';

export interface ShowcaseTabItem {
  id: ShowcaseTabId;
  tabLabel: string;
  tabSubLabel: string;
  captionTitle: string;
  captionDescription: string;
  imageSrc?: string;
  imageAlt?: string;
}

export const DEFAULT_SHOWCASE_TABS: ShowcaseTabItem[] = [
  {
    id: 'workbench',
    tabLabel: '도킹 워크벤치',
    tabSubLabel: 'C / Makefile · Build Pipeline',
    captionTitle: '다중 파일 C/Makefile 에디터 & 빌드 파이프라인',
    captionDescription:
      '전처리(.i), 분할 컴파일, 링킹 흐름과 진단 오류를 한눈에 추적하고, 좌·우 2패인 에디터와 하단 Oscilloscope · Watch/MMIO를 자유롭게 도킹해 작업합니다.',
  },
  {
    id: 'testbed',
    tabLabel: '2D PCB 테스트베드',
    tabSubLabel: 'Sandbox & Verify',
    captionTitle: '실시간 2D PCB 테스트베드 & 결함 주입 검증',
    captionDescription:
      'EVSE 제어 보드와 가상 전기차(EV) 사이에서 CP/PP 전압, 릴레이 접점, 다이오드 불량·누전 결함 시나리오를 주입하고 파형과 함께 검증합니다.',
  },
  {
    id: 'manual',
    tabLabel: '데이터시트 & 매뉴얼',
    tabSubLabel: 'Docs & Reference Manual',
    captionTitle: '내장 가상 MCU 데이터시트 & IEC 61851-1 규격서',
    captionDescription:
      '외부 검색 없이 워크벤치 안에서 레지스터 비트 맵, PWM/ADC 타이밍, 충전 상태 천이 규격을 즉시 열람하며 문제를 해결합니다.',
  },
  {
    id: 'home',
    tabLabel: '타이틀 홈 & 세이브 관리',
    tabSubLabel: 'Profiles & Progress',
    captionTitle: '다중 세이브 프로필 · 진행도 요약 · ZIP 백업',
    captionDescription:
      '여러 학습 프로필을 독립 저장하고, 최근 스테이지 진행도와 Chapter Certification 배지를 한눈에 확인하며 .zip 백업으로 안전하게 보관합니다.',
  },
];
