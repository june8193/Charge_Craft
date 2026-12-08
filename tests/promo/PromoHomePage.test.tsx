// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PromoHomePage } from '../../src/promo/PromoHomePage';
import {
  CONTACT_EMAIL,
  GITHUB_ISSUES_URL,
  GITHUB_RELEASES_PAGE_URL,
  GITHUB_REPO_URL,
} from '../../src/promo/installerResolver';

describe('PromoHomePage integration', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders dark editorial navigation, EVSE/EVCC hero, brief overview, 4 workbench areas, 3-step SmartScreen guide, and email-only footer', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new Error('offline'));

    render(<PromoHomePage initialVersion="2.5.0" fetchFn={fetchMock} />);

    // Header navigation links
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('link', { name: '소개' })).toHaveAttribute('href', '#overview');
    expect(within(header).getByRole('link', { name: '화면 구성' })).toHaveAttribute('href', '#workbench');
    expect(within(header).getByRole('link', { name: '설치' })).toHaveAttribute('href', '#download');
    expect(within(header).getByRole('link', { name: '업데이트 소식' })).toHaveAttribute(
      'href',
      './changelog/',
    );
    expect(within(header).getByRole('link', { name: 'GitHub' })).toHaveAttribute(
      'href',
      GITHUB_REPO_URL,
    );
    expect(within(header).getByRole('link', { name: '내려받기' })).toHaveAttribute(
      'href',
      '#download',
    );

    // Hero EVSE / EVCC scope and version pill linking to changelog
    const hero = screen.getByTestId('promo-hero');
    expect(within(hero).getAllByText(/EVSE/).length).toBeGreaterThan(0);
    expect(within(hero).getAllByText(/EVCC/).length).toBeGreaterThan(0);
    expect(within(hero).getByText(/IEC 61851-1/)).toBeInTheDocument();
    expect(within(hero).getByRole('link', { name: /v2\.5\.0/ })).toHaveAttribute(
      'href',
      './changelog/',
    );

    // Brief overview without dense curriculum/roadmap tables
    const overview = screen.getByTestId('promo-overview');
    expect(overview).toBeInTheDocument();
    expect(within(overview).queryByRole('table')).not.toBeInTheDocument();

    // 4-tab showcase and 4 core workbench areas
    expect(screen.getAllByRole('tab')).toHaveLength(4);
    const workbench = screen.getByTestId('promo-workbench');
    expect(within(workbench).getByText(/Build Pipeline/)).toBeInTheDocument();
    expect(within(workbench).getByText(/Testbed/)).toBeInTheDocument();
    expect(within(workbench).getByText(/Oscilloscope/)).toBeInTheDocument();
    expect(within(workbench).getByText(/Docs & Reference Manual/)).toBeInTheDocument();

    // 3-step SmartScreen & bundled RISC-V compiler guide
    const downloadSection = screen.getByTestId('promo-download');
    expect(within(downloadSection).getAllByText(/추가 정보/).length).toBeGreaterThan(0);
    expect(within(downloadSection).getAllByText(/실행/).length).toBeGreaterThan(0);
    expect(within(downloadSection).getAllByText(/RISC-V/).length).toBeGreaterThan(0);

    // Initial .exe URL preserved on network error
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    const downloadLinks = screen.getAllByTestId('installer-download-cta');
    expect(downloadLinks[0]).toHaveAttribute(
      'href',
      'https://github.com/june8193/Charge_Craft/releases/download/v2.5.0/Charge-Craft-Setup-2.5.0.exe',
    );
    expect(
      within(downloadSection).getByRole('link', { name: '버전별 업데이트 소식 보기' }),
    ).toHaveAttribute('href', './changelog/');

    // Footer: quick links + email only
    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getByRole('link', { name: '홈' })).toHaveAttribute('href', './');
    expect(within(footer).getByRole('link', { name: '업데이트 소식' })).toHaveAttribute(
      'href',
      './changelog/',
    );
    expect(within(footer).getByRole('link', { name: 'GitHub' })).toHaveAttribute(
      'href',
      GITHUB_REPO_URL,
    );
    expect(within(footer).getByRole('link', { name: 'Releases' })).toHaveAttribute(
      'href',
      GITHUB_RELEASES_PAGE_URL,
    );
    expect(within(footer).getByRole('link', { name: 'Issues' })).toHaveAttribute(
      'href',
      GITHUB_ISSUES_URL,
    );
    expect(within(footer).getByRole('link', { name: CONTACT_EMAIL })).toHaveAttribute(
      'href',
      `mailto:${CONTACT_EMAIL}`,
    );
  });

  it('updates installer download CTA with resolved .exe URL, version, and MB size on 200 OK', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          tag_name: 'v2.6.0',
          assets: [
            {
              name: 'Charge-Craft-Setup-2.6.0.exe',
              browser_download_url:
                'https://github.com/june8193/Charge_Craft/releases/download/v2.6.0/Charge-Craft-Setup-2.6.0.exe',
              size: 130_023_424,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(<PromoHomePage initialVersion="2.5.0" fetchFn={fetchMock} />);

    await waitFor(() => {
      const downloadLinks = screen.getAllByTestId('installer-download-cta');
      expect(downloadLinks[0]).toHaveAttribute(
        'href',
        'https://github.com/june8193/Charge_Craft/releases/download/v2.6.0/Charge-Craft-Setup-2.6.0.exe',
      );
    });

    expect(screen.getAllByText(/124\.0 MB/).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /v2\.6\.0/ })).toBeInTheDocument();
  });

  it('falls back to the GitHub Releases page when latest release API returns 404', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 404 }));

    render(<PromoHomePage initialVersion="2.5.0" fetchFn={fetchMock} />);

    await waitFor(() => {
      const downloadLinks = screen.getAllByTestId('installer-download-cta');
      expect(downloadLinks[0]).toHaveAttribute('href', GITHUB_RELEASES_PAGE_URL);
    });
  });

  it('switches showcase tabs on click inside PromoHomePage', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 404 }));

    render(<PromoHomePage initialVersion="2.5.0" fetchFn={fetchMock} />);

    fireEvent.click(screen.getByRole('tab', { name: /데이터시트 & 매뉴얼/ }));
    expect(screen.getByTestId('showcase-wireframe')).toHaveAttribute('data-tab-id', 'manual');

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});
