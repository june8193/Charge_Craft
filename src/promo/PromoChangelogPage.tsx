import { useMemo, type ReactNode } from 'react';
import {
  parseChangelog,
  tokenizeInlineMarkdown,
  type InlineMarkdownToken,
} from './changelogParser';
import { GITHUB_RELEASES_PAGE_URL } from './installerResolver';
import {
  PromoFooter,
  PromoHeader,
  getPromoLinks,
  useLatestInstallerInfo,
} from './promoLayout';

export interface PromoChangelogPageProps {
  markdown: string;
  initialVersion?: string;
  fetchFn?: typeof fetch;
}

const CATEGORY_BADGE_CLASS: Record<string, string> = {
  Added: 'is-added',
  Changed: 'is-changed',
  Fixed: 'is-fixed',
  Removed: 'is-removed',
};

function renderInlineTokens(
  tokens: InlineMarkdownToken[],
  keyPrefix: string,
): ReactNode[] {
  return tokens.map((token, index) => {
    const key = `${keyPrefix}-${index}`;
    switch (token.type) {
      case 'text':
        return token.value;
      case 'code':
        return (
          <code key={key} className="promo-inline-code">
            {token.value}
          </code>
        );
      case 'strong':
        return (
          <strong key={key}>
            {renderInlineTokens(token.children, key)}
          </strong>
        );
      case 'link':
        return (
          <a
            key={key}
            href={token.href}
            target="_blank"
            rel="noopener noreferrer"
            className="promo-inline-link"
          >
            {token.label}
          </a>
        );
    }
  });
}

export function PromoChangelogPage({
  markdown,
  initialVersion = '2.5.0',
  fetchFn,
}: PromoChangelogPageProps) {
  const installerInfo = useLatestInstallerInfo(initialVersion, fetchFn);
  const releases = useMemo(() => parseChangelog(markdown), [markdown]);
  const links = getPromoLinks('changelog');

  const downloadLabel = installerInfo.isFallbackReleasesPage
    ? 'GitHub Releases에서 내려받기'
    : `v${installerInfo.version} 인스톨러 내려받기`;

  return (
    <div className="promo-page">
      <PromoHeader currentPage="changelog" />

      <main className="promo-changelog-main">
        <section className="promo-changelog-hero">
          <div className="promo-container">
            <a href={links.homeHref} className="promo-back-link">
              ← 홈으로 돌아가기
            </a>

            <div className="promo-changelog-header-row">
              <div>
                <div className="promo-section-label">RELEASE NOTES</div>
                <h1 className="promo-changelog-title">업데이트 소식</h1>
                <p className="promo-changelog-subtitle">
                  Charge Craft의 릴리즈별 주요 기능 추가, 개선 및 버그 수정 내역을 확인할 수 있습니다.
                </p>
              </div>

              <div className="promo-changelog-actions">
                <a
                  href={installerInfo.downloadUrl}
                  className="promo-btn promo-btn-primary"
                  data-testid="installer-download-cta"
                >
                  <span>{downloadLabel}</span>
                  {installerInfo.sizeLabel && !installerInfo.isFallbackReleasesPage && (
                    <span className="promo-btn-sub">
                      {installerInfo.fileName} · {installerInfo.sizeLabel}
                    </span>
                  )}
                </a>
                <a
                  href={GITHUB_RELEASES_PAGE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="promo-btn promo-btn-secondary"
                >
                  GitHub Releases
                </a>
              </div>
            </div>

            {releases.length > 0 && (
              <nav className="promo-version-jump" aria-label="버전 바로가기">
                {releases.map((release, index) => (
                  <a
                    key={release.version}
                    href={`#v${release.version}`}
                    className={`promo-jump-pill${index === 0 ? ' is-latest' : ''}`}
                  >
                    <span>v{release.version}</span>
                    <span className="promo-jump-date">{release.date}</span>
                  </a>
                ))}
              </nav>
            )}
          </div>
        </section>

        <section className="promo-changelog-list-section">
          <div className="promo-container">
            {releases.length === 0 ? (
              <div className="promo-card">
                <p className="promo-changelog-empty">표시할 업데이트 내역이 없습니다.</p>
              </div>
            ) : (
              <div className="promo-release-list">
                {releases.map((release, releaseIndex) => (
                  <article
                    key={release.version}
                    id={`v${release.version}`}
                    className="promo-release-card"
                  >
                    <div className="promo-release-header">
                      <div className="promo-release-title-group">
                        <h2 className="promo-release-version">v{release.version}</h2>
                        {releaseIndex === 0 && (
                          <span className="promo-badge promo-badge-accent">Latest</span>
                        )}
                        <time
                          dateTime={release.date}
                          className="promo-release-date"
                        >
                          {release.date}
                        </time>
                      </div>

                      <a
                        href={`${GITHUB_RELEASES_PAGE_URL}/tag/v${release.version}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="promo-release-tag-link"
                      >
                        GitHub Release ↗
                      </a>
                    </div>

                    <div className="promo-release-sections">
                      {release.sections.map((section) => {
                        const badgeModifier =
                          CATEGORY_BADGE_CLASS[section.category] ?? '';
                        return (
                          <div
                            key={`${release.version}-${section.category}`}
                            className="promo-release-section"
                          >
                            <span
                              className={`promo-category-badge${badgeModifier ? ` ${badgeModifier}` : ''}`}
                            >
                              {section.category}
                            </span>

                            <ul className="promo-release-items">
                              {section.items.map((item, itemIndex) => (
                                <li
                                  key={`${release.version}-${section.category}-${itemIndex}`}
                                >
                                  {renderInlineTokens(
                                    tokenizeInlineMarkdown(item),
                                    `${release.version}-${section.category}-${itemIndex}`,
                                  )}
                                </li>
                              ))}
                            </ul>
                          </div>
                        );
                      })}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>

      <PromoFooter currentPage="changelog" />
    </div>
  );
}
