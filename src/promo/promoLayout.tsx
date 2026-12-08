import { useEffect, useState } from 'react';
import {
  CONTACT_EMAIL,
  GITHUB_ISSUES_URL,
  GITHUB_RELEASES_PAGE_URL,
  GITHUB_REPO_URL,
  createInitialInstallerInfo,
  resolveLatestInstallerInfo,
  type InstallerDownloadInfo,
} from './installerResolver';

export function useLatestInstallerInfo(
  initialVersion: string,
  fetchFn?: typeof fetch,
): InstallerDownloadInfo {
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

  return installerInfo;
}

export type PromoPageKind = 'home' | 'changelog';

export interface PromoNavLinks {
  homeHref: string;
  changelogHref: string;
  overviewHref: string;
  workbenchHref: string;
  downloadHref: string;
  iconHref: string;
}

export function getPromoLinks(currentPage: PromoPageKind): PromoNavLinks {
  const isHome = currentPage === 'home';
  const rootPrefix = isHome ? '' : '../';
  return {
    homeHref: isHome ? './' : '../',
    changelogHref: isHome ? './changelog/' : './',
    overviewHref: `${rootPrefix}#overview`,
    workbenchHref: `${rootPrefix}#workbench`,
    downloadHref: `${rootPrefix}#download`,
    iconHref: `${rootPrefix}icon.png`,
  };
}

export function PromoHeader({ currentPage }: { currentPage: PromoPageKind }) {
  const links = getPromoLinks(currentPage);

  return (
    <header className="promo-header">
      <div className="promo-container promo-header-inner">
        <a href={links.homeHref} className="promo-brand">
          <img
            src={links.iconHref}
            alt=""
            width={24}
            height={24}
            className="promo-brand-icon"
          />
          <span className="promo-brand-name">Charge Craft</span>
        </a>

        <nav className="promo-nav" aria-label="주 메뉴">
          <a href={links.overviewHref} className="promo-nav-link">
            소개
          </a>
          <a href={links.workbenchHref} className="promo-nav-link">
            화면 구성
          </a>
          <a href={links.downloadHref} className="promo-nav-link">
            설치
          </a>
          <a
            href={links.changelogHref}
            className={`promo-nav-link${currentPage === 'changelog' ? ' is-active' : ''}`}
            aria-current={currentPage === 'changelog' ? 'page' : undefined}
          >
            업데이트 소식
          </a>
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="promo-nav-link"
          >
            GitHub
          </a>
          <a href={links.downloadHref} className="promo-nav-cta">
            내려받기
          </a>
        </nav>
      </div>
    </header>
  );
}

export function PromoFooter({ currentPage }: { currentPage: PromoPageKind }) {
  const links = getPromoLinks(currentPage);

  return (
    <footer className="promo-footer">
      <div className="promo-container promo-footer-inner">
        <div className="promo-footer-brand">
          <span className="promo-footer-title">Charge Craft</span>
          <p className="promo-footer-desc">
            가상 MCU와 2D PCB 테스트베드로 EVSE · EVCC 펌웨어와 C 빌드 시스템을 직접 실습하는 데스크톱 학습 게임
          </p>
        </div>

        <div className="promo-footer-columns">
          <div className="promo-footer-col">
            <span className="promo-footer-col-title">바로가기</span>
            <ul className="promo-footer-links">
              <li>
                <a href={links.homeHref}>홈</a>
              </li>
              <li>
                <a href={links.changelogHref}>업데이트 소식</a>
              </li>
              <li>
                <a href={GITHUB_REPO_URL} target="_blank" rel="noopener noreferrer">
                  GitHub
                </a>
              </li>
              <li>
                <a href={GITHUB_RELEASES_PAGE_URL} target="_blank" rel="noopener noreferrer">
                  Releases
                </a>
              </li>
              <li>
                <a href={GITHUB_ISSUES_URL} target="_blank" rel="noopener noreferrer">
                  Issues
                </a>
              </li>
            </ul>
          </div>

          <div className="promo-footer-col">
            <span className="promo-footer-col-title">문의</span>
            <ul className="promo-footer-links">
              <li>
                <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}
