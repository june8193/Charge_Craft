export interface InstallerDownloadInfo {
  version: string;
  fileName: string;
  downloadUrl: string;
  sizeLabel?: string;
  isFallbackReleasesPage: boolean;
}

interface GitHubReleaseAsset {
  name?: unknown;
  browser_download_url?: unknown;
  size?: unknown;
}

interface GitHubLatestReleasePayload {
  tag_name?: unknown;
  assets?: unknown;
}

export const GITHUB_REPO_URL = 'https://github.com/june8193/Charge_Craft';
export const GITHUB_RELEASES_PAGE_URL = `${GITHUB_REPO_URL}/releases`;
export const GITHUB_ISSUES_URL = `${GITHUB_REPO_URL}/issues`;
export const GITHUB_LATEST_RELEASE_API_URL =
  'https://api.github.com/repos/june8193/Charge_Craft/releases/latest';
export const CONTACT_EMAIL = 'june8193@gmail.com';

export function normalizeVersion(rawVersion: string): string {
  return rawVersion.trim().replace(/^v/i, '');
}

export function createInitialInstallerInfo(version: string): InstallerDownloadInfo {
  const normalized = normalizeVersion(version);
  const fileName = `Charge-Craft-Setup-${normalized}.exe`;
  return {
    version: normalized,
    fileName,
    downloadUrl: `${GITHUB_RELEASES_PAGE_URL}/download/v${normalized}/${fileName}`,
    isFallbackReleasesPage: false,
  };
}

function formatMegabytes(bytes: unknown): string | undefined {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) {
    return undefined;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function selectInstallerAsset(
  assets: unknown,
): { name: string; browser_download_url: string; size?: number } | undefined {
  if (!Array.isArray(assets)) {
    return undefined;
  }
  const exeAssets = assets.filter(
    (asset): asset is GitHubReleaseAsset & { name: string; browser_download_url: string } =>
      typeof asset === 'object' &&
      asset !== null &&
      typeof (asset as GitHubReleaseAsset).name === 'string' &&
      ((asset as GitHubReleaseAsset).name as string).toLowerCase().endsWith('.exe') &&
      typeof (asset as GitHubReleaseAsset).browser_download_url === 'string',
  );
  if (exeAssets.length === 0) {
    return undefined;
  }
  const preferred =
    exeAssets.find((asset) => asset.name.startsWith('Charge-Craft-Setup-')) ?? exeAssets[0];
  return {
    name: preferred.name,
    browser_download_url: preferred.browser_download_url,
    size: typeof preferred.size === 'number' ? preferred.size : undefined,
  };
}

export async function resolveLatestInstallerInfo(
  initialVersion: string,
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<InstallerDownloadInfo> {
  const initialInfo = createInitialInstallerInfo(initialVersion);
  if (typeof fetchFn !== 'function') {
    return initialInfo;
  }

  try {
    const response = await fetchFn(GITHUB_LATEST_RELEASE_API_URL, {
      headers: { Accept: 'application/vnd.github+json' },
    });

    if (response.status === 404) {
      return {
        ...initialInfo,
        downloadUrl: GITHUB_RELEASES_PAGE_URL,
        isFallbackReleasesPage: true,
      };
    }

    if (!response.ok) {
      return initialInfo;
    }

    const payload = (await response.json()) as GitHubLatestReleasePayload;
    const exeAsset = selectInstallerAsset(payload.assets);
    if (!exeAsset) {
      return initialInfo;
    }

    const resolvedVersion =
      typeof payload.tag_name === 'string' && normalizeVersion(payload.tag_name).length > 0
        ? normalizeVersion(payload.tag_name)
        : initialInfo.version;

    const sizeLabel = formatMegabytes(exeAsset.size);

    return {
      version: resolvedVersion,
      fileName: exeAsset.name,
      downloadUrl: exeAsset.browser_download_url,
      ...(sizeLabel ? { sizeLabel } : {}),
      isFallbackReleasesPage: false,
    };
  } catch {
    return initialInfo;
  }
}
