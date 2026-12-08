import { describe, expect, it, vi } from 'vitest';
import {
  GITHUB_LATEST_RELEASE_API_URL,
  GITHUB_RELEASES_PAGE_URL,
  createInitialInstallerInfo,
  resolveLatestInstallerInfo,
} from '../../src/promo/installerResolver';

describe('Windows installer download resolver', () => {
  it('builds initial installer metadata from the build version', () => {
    const info = createInitialInstallerInfo('v2.5.0');

    expect(info).toEqual({
      version: '2.5.0',
      fileName: 'Charge-Craft-Setup-2.5.0.exe',
      downloadUrl:
        'https://github.com/june8193/Charge_Craft/releases/download/v2.5.0/Charge-Craft-Setup-2.5.0.exe',
      isFallbackReleasesPage: false,
    });
  });

  it('updates version, fileName, downloadUrl, and MB sizeLabel on 200 OK with an .exe asset', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          tag_name: 'v2.6.0',
          assets: [
            {
              name: 'latest.yml',
              browser_download_url:
                'https://github.com/june8193/Charge_Craft/releases/download/v2.6.0/latest.yml',
              size: 512,
            },
            {
              name: 'Charge-Craft-Setup-2.6.0.exe',
              browser_download_url:
                'https://github.com/june8193/Charge_Craft/releases/download/v2.6.0/Charge-Craft-Setup-2.6.0.exe',
              size: 130_023_424, // 124.0 MB
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const resolved = await resolveLatestInstallerInfo('2.5.0', fetchMock);

    expect(fetchMock).toHaveBeenCalledWith(GITHUB_LATEST_RELEASE_API_URL, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    expect(resolved).toEqual({
      version: '2.6.0',
      fileName: 'Charge-Craft-Setup-2.6.0.exe',
      downloadUrl:
        'https://github.com/june8193/Charge_Craft/releases/download/v2.6.0/Charge-Craft-Setup-2.6.0.exe',
      sizeLabel: '124.0 MB',
      isFallbackReleasesPage: false,
    });
  });

  it('falls back to the GitHub Releases page when latest release returns 404', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 404 }));

    const resolved = await resolveLatestInstallerInfo('2.5.0', fetchMock);

    expect(resolved).toEqual({
      version: '2.5.0',
      fileName: 'Charge-Craft-Setup-2.5.0.exe',
      downloadUrl: GITHUB_RELEASES_PAGE_URL,
      isFallbackReleasesPage: true,
    });
  });

  it('keeps the initial build-version .exe URL on rate limit (403/429) or network errors', async () => {
    const rateLimitFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 403 }));
    const networkFailFetch = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new Error('Network offline'));
    const noExeFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ tag_name: 'v2.6.0', assets: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const expectedInitial = createInitialInstallerInfo('2.5.0');

    await expect(resolveLatestInstallerInfo('2.5.0', rateLimitFetch)).resolves.toEqual(
      expectedInitial,
    );
    await expect(resolveLatestInstallerInfo('2.5.0', networkFailFetch)).resolves.toEqual(
      expectedInitial,
    );
    await expect(resolveLatestInstallerInfo('2.5.0', noExeFetch)).resolves.toEqual(
      expectedInitial,
    );
  });
});
