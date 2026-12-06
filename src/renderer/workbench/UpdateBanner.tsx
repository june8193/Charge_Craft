import type { AppUpdateStatus } from '../../main/ipcContract';

export interface UpdateBannerProps {
  status: AppUpdateStatus;
  dismissed?: boolean;
  isInstalling?: boolean;
  onRestartAndInstall: () => void;
  onRetry: () => void;
  onDismiss: () => void;
}

/**
 * Returns whether the slim update banner should be visible for the given update status.
 * Auto checks stay silent until an update is downloaded; manual checks surface all non-idle states.
 */
export function shouldShowUpdateBanner(status: AppUpdateStatus): boolean {
  if (status.state === 'idle') {
    return false;
  }
  if (status.source === 'auto') {
    return status.state === 'downloaded';
  }
  return true;
}

export function formatVersionLabel(version: string): string {
  return version.startsWith('v') ? version : `v${version}`;
}

/**
 * Returns a concise progress label for in-flight update states (`checking`,
 * `available`, `downloading`), or `null` when no check or download is active.
 */
export function formatUpdateProgressLabel(status: AppUpdateStatus): string | null {
  switch (status.state) {
    case 'checking':
      return '업데이트 확인 중…';
    case 'available':
      return '업데이트 다운로드 준비 중…';
    case 'downloading': {
      const clamped = Math.min(100, Math.max(0, Math.round(status.percent)));
      return `업데이트 다운로드 중… (${clamped}%)`;
    }
    default:
      return null;
  }
}

/**
 * Slim top banner rendered directly below the Top HUD in the main WorkbenchShell.
 */
export function UpdateBanner({
  status,
  dismissed = false,
  isInstalling = false,
  onRestartAndInstall,
  onRetry,
  onDismiss,
}: UpdateBannerProps) {
  if (dismissed || !shouldShowUpdateBanner(status)) {
    return null;
  }

  let toneClass = 'is-info';
  let message = '';
  let progressPercent: number | null = null;

  switch (status.state) {
    case 'checking':
      message = '업데이트를 확인하는 중입니다...';
      break;
    case 'available':
      message = `새 버전 ${formatVersionLabel(status.version)} 확인됨 — 다운로드를 준비하는 중입니다...`;
      break;
    case 'downloading': {
      const clamped = Math.min(100, Math.max(0, Math.round(status.percent)));
      progressPercent = clamped;
      message = `새 버전 ${formatVersionLabel(status.version)} 다운로드 중... (${clamped}%)`;
      break;
    }
    case 'downloaded':
      toneClass = 'is-ready';
      message = `새 버전 ${formatVersionLabel(status.version)} 다운로드 완료 — 재시작하여 설치할 수 있습니다.`;
      break;
    case 'up-to-date':
      toneClass = 'is-success';
      message = `현재 최신 버전(${formatVersionLabel(status.currentVersion)})을 사용 중입니다.`;
      break;
    case 'error':
      toneClass = 'is-error';
      message = `업데이트 확인 오류: ${status.message}`;
      break;
    case 'unsupported':
      toneClass = 'is-muted';
      message = '개발 환경(미패키징)에서는 자동 업데이트를 사용할 수 없습니다.';
      break;
  }

  return (
    <div
      className={`cc-update-banner ${toneClass}`}
      role="status"
      aria-live="polite"
      data-testid="update-banner"
    >
      <div className="cc-update-banner-main">
        <span className="cc-update-banner-text">{message}</span>
        {progressPercent !== null && (
          <div
            className="cc-update-progress"
            role="progressbar"
            aria-label="업데이트 다운로드 진행률"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            data-testid="update-banner-progress"
          >
            <div
              className="cc-update-progress-fill"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        )}
      </div>

      <div className="cc-update-banner-actions">
        {status.state === 'downloaded' && (
          <>
            <button
              type="button"
              className="cc-update-action-btn is-primary"
              data-testid="update-banner-install"
              disabled={isInstalling}
              onClick={onRestartAndInstall}
            >
              {isInstalling ? '설치 준비 중…' : '지금 재시작하여 설치'}
            </button>
            <button
              type="button"
              className="cc-update-action-btn"
              data-testid="update-banner-later"
              disabled={isInstalling}
              onClick={onDismiss}
            >
              나중에
            </button>
          </>
        )}
        {status.state === 'error' && (
          <button
            type="button"
            className="cc-update-action-btn is-primary"
            data-testid="update-banner-retry"
            onClick={onRetry}
          >
            다시 시도
          </button>
        )}
        <button
          type="button"
          className="cc-update-dismiss-btn"
          data-testid="update-banner-dismiss"
          aria-label="닫기"
          title="닫기"
          onClick={onDismiss}
        >
          ×
        </button>
      </div>
    </div>
  );
}
