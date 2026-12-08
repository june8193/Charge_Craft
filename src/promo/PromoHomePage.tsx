import { useEffect, useState } from 'react';
import {
  GITHUB_REPO_URL,
  createInitialInstallerInfo,
  resolveLatestInstallerInfo,
  type InstallerDownloadInfo,
} from './installerResolver';
import { ShowcaseFrame } from './ShowcaseFrame';
import type { ShowcaseTabItem } from './showcaseData';
import { PromoFooter, PromoHeader, getPromoLinks } from './promoLayout';

export interface PromoHomePageProps {
  initialVersion?: string;
  fetchFn?: typeof fetch;
  showcaseTabs?: ShowcaseTabItem[];
}

interface OverviewCard {
  eyebrow: string;
  title: string;
  description: string;
}

interface WorkbenchArea {
  badge: string;
  title: string;
  description: string;
}

interface InstallStep {
  step: string;
  title: string;
  description: string;
}

const OVERVIEW_CARDS: OverviewCard[] = [
  {
    eyebrow: 'VIRTUAL MCU',
    title: '베어메탈 RV32IM 레지스터 제어',
    description:
      '가상 MCU의 GPIO, ADC, 타이머/PWM, 인터럽트 레지스터를 C 코드로 직접 제어하며 임베디드 펌웨어의 동작 원리를 익힙니다.',
  },
  {
    eyebrow: 'BUILD PIPELINE',
    title: '전처리 · 분할 컴파일 · 링킹 학습',
    description:
      '단일 실행 버튼 대신 전처리(.i), 컴파일, 링킹과 Makefile 의존성 구성을 직접 다루며 C 빌드 시스템의 실체를 이해합니다.',
  },
  {
    eyebrow: 'ABSTRACTION LADDER',
    title: '비트 연산에서 충전 상태 머신까지',
    description:
      '레지스터 비트 마스킹부터 사용자 정의 HAL 드라이버, IEC 61851-1 CP/PP 안전 제어 모듈까지 하나의 코드베이스를 점진적으로 확장합니다.',
  },
  {
    eyebrow: 'VERIFICATION',
    title: '결정론적 결함 주입 & 파형 검증',
    description:
      '정상 충전 시퀀스뿐 아니라 다이오드 불량, 100ms 차단, 릴레이 융착 등 안전 경계 조건을 2D PCB 테스트베드에서 결정론적으로 검증합니다.',
  },
];

const WORKBENCH_AREAS: WorkbenchArea[] = [
  {
    badge: '01 · EDITOR & BUILD',
    title: 'C/Makefile 에디터 & Build Pipeline',
    description:
      '좌·우 분할 다중 탭 에디터와 빌드 파이프라인 진단 뷰로 컴파일 경고, 링커 심볼, 전처리 결과를 즉시 확인합니다.',
  },
  {
    badge: '02 · HARDWARE SIM',
    title: '2D PCB Testbed (Sandbox · Verify)',
    description:
      '보드의 LED, 릴레이, EV 연결 상태를 실시간 관찰하는 Sandbox 모드와 자동 시나리오 채점을 수행하는 Verify 모드를 전환합니다.',
  },
  {
    badge: '03 · TELEMETRY',
    title: 'Oscilloscope & Watch & MMIO',
    description:
      'CP/PWM 아날로그 파형과 주변장치 레지스터(MMIO) 비트 상태를 시뮬레이션 타임라인에 맞춰 동시에 추적합니다.',
  },
  {
    badge: '04 · REFERENCE',
    title: '내장 Docs & Reference Manual',
    description:
      '가상 MCU 데이터시트, IEC 61851-1 규격 요약, C·빌드 가이드를 워크벤치 내부 탭에서 바로 열람합니다.',
  },
];

const INSTALL_STEPS: InstallStep[] = [
  {
    step: 'STEP 01',
    title: 'Windows 인스톨러 내려받기 및 실행',
    description:
      'Windows 10/11(64비트) 환경에서 Charge-Craft-Setup-<version>.exe 설치 파일을 내려받아 실행합니다.',
  },
  {
    step: 'STEP 02',
    title: 'SmartScreen 안내 통과 (추가 정보 → 실행)',
    description:
      '코드 서명이 아직 적용되지 않아 Windows SmartScreen 경고가 표시될 수 있습니다. 창의 "추가 정보"를 누른 뒤 "실행"을 선택하세요.',
  },
  {
    step: 'STEP 03',
    title: '별도 툴체인 없이 바로 학습 시작',
    description:
      '내장 RISC-V 컴파일러(Clang/LLD)와 시뮬레이터가 함께 패키징되어 추가 개발 도구 설치 없이 즉시 실행됩니다.',
  },
];

function formatInstallerMeta(info: InstallerDownloadInfo): string {
  if (info.isFallbackReleasesPage) {
    return 'GitHub Releases 목록에서 최신 설치 파일을 확인하세요';
  }
  return info.sizeLabel
    ? `${info.fileName} · ${info.sizeLabel}`
    : info.fileName;
}

export function PromoHomePage({
  initialVersion = '2.5.0',
  fetchFn,
  showcaseTabs,
}: PromoHomePageProps) {
  const [installerInfo, setInstallerInfo] = useState<InstallerDownloadInfo>(() =>
    createInitialInstallerInfo(initialVersion),
  );

  useEffect(() => {
    let cancelled = false;
    setInstallerInfo(createInitialInstallerInfo(initialVersion));

    void resolveLatestInstallerInfo(initialVersion, fetchFn).then((resolved) => {
      if (!cancelled) {
        setInstallerInfo(resolved);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [initialVersion, fetchFn]);

  const links = getPromoLinks('home');
  const downloadCtaLabel = installerInfo.isFallbackReleasesPage
    ? 'GitHub Releases에서 내려받기'
    : 'Windows 인스톨러 내려받기';

  return (
    <div className="promo-page">
      <PromoHeader currentPage="home" />

      <main>
        <section className="promo-hero" data-testid="promo-hero">
          <div className="promo-container">
            <div className="promo-hero-meta">
              <a href={links.changelogHref} className="promo-version-pill">
                <span className="promo-version-dot" aria-hidden="true" />
                <span>v{installerInfo.version}</span>
                <span className="promo-version-sep" aria-hidden="true">
                  ·
                </span>
                <span>업데이트 소식</span>
              </a>
              <span className="promo-platform-pill">Windows 10 / 11 · Desktop App</span>
            </div>

            <h1 className="promo-hero-title">
              EVSE · EVCC 펌웨어와 C 빌드 시스템을
              <br />
              가상 보드 위에서 직접 설계하다
            </h1>

            <p className="promo-hero-subtitle">
              Charge Craft는 C 기본 문법을 아는 학습자가 가상 MCU 레지스터 제어부터
              분할 컴파일·링킹, 안전 보호 로직까지 직접 작성하고 검증하는 임베디드 학습 게임입니다.
              현재 <strong>IEC 61851-1 완속 충전기(EVSE)</strong> 실습 환경을 제공하며,
              향후 전기차 통신 제어기(<strong>EVCC</strong>) 커리큘럼으로 확장될 예정입니다.
            </p>

            <div className="promo-hero-actions">
              <a
                href={installerInfo.downloadUrl}
                className="promo-btn promo-btn-primary"
                data-testid="installer-download-cta"
              >
                <span>{downloadCtaLabel}</span>
                <span className="promo-btn-sub">{formatInstallerMeta(installerInfo)}</span>
              </a>

              <a
                href={GITHUB_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="promo-btn promo-btn-secondary"
              >
                GitHub 저장소 보기
              </a>
            </div>
          </div>
        </section>

        <section className="promo-section promo-section-showcase">
          <div className="promo-container">
            <ShowcaseFrame tabs={showcaseTabs} />
          </div>
        </section>

        <section id="overview" className="promo-section" data-testid="promo-overview">
          <div className="promo-container">
            <div className="promo-section-header">
              <div className="promo-section-label">GAME OVERVIEW</div>
              <div className="promo-section-heading">
                <h2>코드를 실행하는 법이 아니라, 펌웨어가 보드를 움직이는 구조를 배웁니다</h2>
                <p>
                  단순한 퍼즐 풀이가 아닌 단일 지속 프로젝트 위에서, 레지스터 제어와 C 빌드 파이프라인을
                  함께 다룹니다.
                </p>
              </div>
            </div>

            <div className="promo-grid-2">
              {OVERVIEW_CARDS.map((card) => (
                <article key={card.eyebrow} className="promo-card">
                  <span className="promo-card-eyebrow">{card.eyebrow}</span>
                  <h3>{card.title}</h3>
                  <p>{card.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="workbench" className="promo-section" data-testid="promo-workbench">
          <div className="promo-container">
            <div className="promo-section-header">
              <div className="promo-section-label">WORKBENCH</div>
              <div className="promo-section-heading">
                <h2>한 화면에 도킹된 4대 워크벤치 환경</h2>
                <p>
                  코드 편집, 빌드 진단, 보드 테스트베드, 오실로스코프와 데이터시트를 창 겹침 없이
                  동시에 다룹니다.
                </p>
              </div>
            </div>

            <div className="promo-grid-2">
              {WORKBENCH_AREAS.map((area) => (
                <article key={area.badge} className="promo-card">
                  <span className="promo-card-eyebrow promo-accent-text">{area.badge}</span>
                  <h3>{area.title}</h3>
                  <p>{area.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="download" className="promo-section promo-section-last" data-testid="promo-download">
          <div className="promo-container">
            <div className="promo-section-header">
              <div className="promo-section-label">INSTALL &amp; DOWNLOAD</div>
              <div className="promo-section-heading">
                <h2>Windows 데스크톱 인스톨러 설치 안내</h2>
                <p>
                  내장 RISC-V Clang/LLD 툴체인이 포함되어 설치 후 곧바로 펌웨어 빌드와 시뮬레이션을
                  실행할 수 있습니다.
                </p>
              </div>
            </div>

            <div className="promo-download-card">
              <div className="promo-download-info">
                <div className="promo-download-badges">
                  <span className="promo-badge promo-badge-accent">v{installerInfo.version}</span>
                  <span className="promo-badge">Windows 10/11 (x64)</span>
                  {installerInfo.sizeLabel && (
                    <span className="promo-badge promo-badge-green">{installerInfo.sizeLabel}</span>
                  )}
                </div>
                <h3>{installerInfo.fileName}</h3>
                <p className="promo-download-note">
                  {installerInfo.isFallbackReleasesPage
                    ? '최신 릴리즈 에셋을 찾지 못해 GitHub Releases 목록 페이지로 연결됩니다.'
                    : 'GitHub Releases 공식 배포 인스톨러를 직접 내려받습니다.'}
                </p>
              </div>

              <div className="promo-download-actions">
                <a
                  href={installerInfo.downloadUrl}
                  className="promo-btn promo-btn-primary"
                  data-testid="installer-download-cta"
                >
                  {downloadCtaLabel}
                </a>
                <a href={links.changelogHref} className="promo-btn promo-btn-secondary">
                  버전별 업데이트 소식 보기
                </a>
              </div>
            </div>

            <div className="promo-steps-grid">
              {INSTALL_STEPS.map((item) => (
                <article key={item.step} className="promo-card promo-step-card">
                  <span className="promo-card-eyebrow promo-amber-text">{item.step}</span>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>

      <PromoFooter currentPage="home" />
    </div>
  );
}
