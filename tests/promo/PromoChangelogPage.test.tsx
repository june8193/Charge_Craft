// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { PromoChangelogPage } from '../../src/promo/PromoChangelogPage';
import {
  CONTACT_EMAIL,
  GITHUB_RELEASES_PAGE_URL,
  GITHUB_REPO_URL,
} from '../../src/promo/installerResolver';

const SAMPLE_CHANGELOG = `# Changelog

## [2.5.0] - 2026-12-08

### Added
- **게임 타이틀 홈 화면(\`HomeScreen\`)**: 신규 진입 흐름 추가 ([상세 스펙](.backlog/done/home/spec.md))
- **외부 참고**: [Keep a Changelog](https://keepachangelog.com/ko/1.1.0/) 준수

### Changed
- **테마 통일**: 다크 토큰 적용

## [2.4.1] - 2026-12-07

### Fixed
- **렌더러 테스트 수정**: \`EditorView\` 경합 수정
`;

describe('PromoChangelogPage integration', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders header with active changelog nav, back link, installer CTA, version jump pills, Latest badge, release tag links, and sanitized inline tokens', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          tag_name: 'v2.5.0',
          assets: [
            {
              name: 'Charge-Craft-Setup-2.5.0.exe',
              browser_download_url:
                'https://github.com/june8193/Charge_Craft/releases/download/v2.5.0/Charge-Craft-Setup-2.5.0.exe',
              size: 104_857_600,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(
      <PromoChangelogPage
        markdown={SAMPLE_CHANGELOG}
        initialVersion="2.5.0"
        fetchFn={fetchMock}
      />,
    );

    // Header navigation uses ../ relative paths for subpath safety and marks changelog active
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('link', { name: 'Charge Craft' })).toHaveAttribute('href', '../');
    expect(within(header).getByRole('link', { name: '소개' })).toHaveAttribute('href', '../#overview');
    expect(within(header).getByRole('link', { name: '화면 구성' })).toHaveAttribute('href', '../#workbench');
    expect(within(header).getByRole('link', { name: '설치' })).toHaveAttribute('href', '../#download');
    const activeNav = within(header).getByRole('link', { name: '업데이트 소식' });
    expect(activeNav).toHaveAttribute('href', './');
    expect(activeNav).toHaveAttribute('aria-current', 'page');

    // Back to home link
    expect(screen.getByRole('link', { name: '← 홈으로 돌아가기' })).toHaveAttribute('href', '../');

    // Installer CTA & GitHub Releases link
    await waitFor(() => {
      expect(screen.getByTestId('installer-download-cta')).toHaveAttribute(
        'href',
        'https://github.com/june8193/Charge_Craft/releases/download/v2.5.0/Charge-Craft-Setup-2.5.0.exe',
      );
    });
    expect(screen.getByRole('link', { name: 'GitHub Releases' })).toHaveAttribute(
      'href',
      GITHUB_RELEASES_PAGE_URL,
    );

    // Version jump pills
    const jumpNav = screen.getByRole('navigation', { name: '버전 바로가기' });
    expect(within(jumpNav).getByRole('link', { name: /v2\.5\.0/ })).toHaveAttribute('href', '#v2.5.0');
    expect(within(jumpNav).getByRole('link', { name: /v2\.4\.1/ })).toHaveAttribute('href', '#v2.4.1');

    // Release cards: Latest badge on first release, GitHub tag links, category badges
    const latestCard = document.getElementById('v2.5.0');
    expect(latestCard).not.toBeNull();
    expect(within(latestCard!).getByText('Latest')).toBeInTheDocument();
    expect(within(latestCard!).getByText('2026-12-08')).toBeInTheDocument();
    expect(within(latestCard!).getByRole('link', { name: /GitHub Release/ })).toHaveAttribute(
      'href',
      `${GITHUB_RELEASES_PAGE_URL}/tag/v2.5.0`,
    );
    expect(within(latestCard!).getByText('Added')).toBeInTheDocument();
    expect(within(latestCard!).getByText('Changed')).toBeInTheDocument();

    const olderCard = document.getElementById('v2.4.1');
    expect(olderCard).not.toBeNull();
    expect(within(olderCard!).queryByText('Latest')).not.toBeInTheDocument();
    expect(within(olderCard!).getByRole('link', { name: /GitHub Release/ })).toHaveAttribute(
      'href',
      `${GITHUB_RELEASES_PAGE_URL}/tag/v2.4.1`,
    );
    expect(within(olderCard!).getByText('Fixed')).toBeInTheDocument();

    // Inline markdown tokens rendered safely without .backlog remnants
    expect(screen.queryByText(/\.backlog/)).not.toBeInTheDocument();
    expect(within(latestCard!).getByText('HomeScreen').tagName).toBe('CODE');
    expect(within(latestCard!).getByRole('link', { name: 'Keep a Changelog' })).toHaveAttribute(
      'href',
      'https://keepachangelog.com/ko/1.1.0/',
    );

    // Footer relative links
    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getByRole('link', { name: '홈' })).toHaveAttribute('href', '../');
    expect(within(footer).getByRole('link', { name: '업데이트 소식' })).toHaveAttribute('href', './');
    expect(within(footer).getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', GITHUB_REPO_URL);
    expect(within(footer).getByRole('link', { name: CONTACT_EMAIL })).toHaveAttribute(
      'href',
      `mailto:${CONTACT_EMAIL}`,
    );
  });

  it('renders empty state and falls back to GitHub Releases CTA when no releases or 404 API response', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 404 }));

    render(
      <PromoChangelogPage
        markdown="# Changelog\n"
        initialVersion="2.5.0"
        fetchFn={fetchMock}
      />,
    );

    expect(screen.getByText('표시할 업데이트 내역이 없습니다.')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: '버전 바로가기' })).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId('installer-download-cta')).toHaveAttribute(
        'href',
        GITHUB_RELEASES_PAGE_URL,
      );
    });
  });
});
