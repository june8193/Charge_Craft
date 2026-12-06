// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { UpdateBanner } from '../../src/renderer/workbench/UpdateBanner';
import type { AppUpdateStatus } from '../../src/main/ipcContract';

function renderBanner(
  status: AppUpdateStatus,
  overrides: {
    dismissed?: boolean;
    isInstalling?: boolean;
    onRestartAndInstall?: () => void;
    onRetry?: () => void;
    onDismiss?: () => void;
  } = {},
) {
  const onRestartAndInstall = overrides.onRestartAndInstall ?? vi.fn();
  const onRetry = overrides.onRetry ?? vi.fn();
  const onDismiss = overrides.onDismiss ?? vi.fn();

  const view = render(
    <UpdateBanner
      status={status}
      dismissed={overrides.dismissed}
      isInstalling={overrides.isInstalling}
      onRestartAndInstall={onRestartAndInstall}
      onRetry={onRetry}
      onDismiss={onDismiss}
    />,
  );

  return { ...view, onRestartAndInstall, onRetry, onDismiss };
}

describe('UpdateBanner', () => {
  it('renders nothing when status is idle or dismissed', () => {
    const { rerender } = renderBanner({ state: 'idle' });
    expect(screen.queryByTestId('update-banner')).not.toBeInTheDocument();

    rerender(
      <UpdateBanner
        status={{ state: 'downloaded', version: '2.1.0', source: 'auto' }}
        dismissed
        onRestartAndInstall={vi.fn()}
        onRetry={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('update-banner')).not.toBeInTheDocument();
  });

  it('hides non-downloaded states when source is auto, and shows downloaded', () => {
    const hiddenAutoStates: AppUpdateStatus[] = [
      { state: 'checking', source: 'auto' },
      { state: 'available', version: '2.1.0', source: 'auto' },
      { state: 'downloading', version: '2.1.0', percent: 45, source: 'auto' },
      { state: 'up-to-date', currentVersion: '2.0.0', source: 'auto' },
      { state: 'error', message: 'Network failed', source: 'auto' },
      { state: 'unsupported', reason: 'not-packaged', source: 'auto' },
    ];

    for (const status of hiddenAutoStates) {
      const { unmount } = renderBanner(status);
      expect(screen.queryByTestId('update-banner')).not.toBeInTheDocument();
      unmount();
    }

    const { onRestartAndInstall, onDismiss } = renderBanner({
      state: 'downloaded',
      version: '2.1.0',
      source: 'auto',
    });

    const banner = screen.getByTestId('update-banner');
    expect(banner).toHaveTextContent('2.1.0');
    fireEvent.click(screen.getByTestId('update-banner-install'));
    expect(onRestartAndInstall).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('update-banner-later'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('shows checking, available, and downloading progress bar when source is manual', () => {
    const { rerender, onDismiss } = renderBanner({ state: 'checking', source: 'manual' });
    expect(screen.getByTestId('update-banner')).toHaveTextContent(/확인/);

    rerender(
      <UpdateBanner
        status={{ state: 'available', version: '2.1.0', source: 'manual' }}
        onRestartAndInstall={vi.fn()}
        onRetry={vi.fn()}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.getByTestId('update-banner')).toHaveTextContent('2.1.0');

    rerender(
      <UpdateBanner
        status={{ state: 'downloading', version: '2.1.0', percent: 62.4, source: 'manual' }}
        onRestartAndInstall={vi.fn()}
        onRetry={vi.fn()}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.getByTestId('update-banner')).toHaveTextContent('62%');
    const progress = screen.getByTestId('update-banner-progress');
    expect(progress).toHaveAttribute('role', 'progressbar');
    expect(progress).toHaveAttribute('aria-valuenow', '62');

    fireEvent.click(screen.getByTestId('update-banner-dismiss'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('shows up-to-date, error with retry, and unsupported states when source is manual', () => {
    const { rerender, onRetry, onDismiss } = renderBanner({
      state: 'up-to-date',
      currentVersion: '2.0.0',
      source: 'manual',
    });
    expect(screen.getByTestId('update-banner')).toHaveTextContent('v2.0.0');

    rerender(
      <UpdateBanner
        status={{ state: 'error', message: 'Timeout', source: 'manual' }}
        onRestartAndInstall={vi.fn()}
        onRetry={onRetry}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.getByTestId('update-banner')).toHaveTextContent('Timeout');
    fireEvent.click(screen.getByTestId('update-banner-retry'));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      <UpdateBanner
        status={{ state: 'unsupported', reason: 'not-packaged', source: 'manual' }}
        onRestartAndInstall={vi.fn()}
        onRetry={onRetry}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.getByTestId('update-banner')).toHaveTextContent(/개발 환경/);
  });

  it('shows preparing label and disables install and later buttons while isInstalling is true', () => {
    const { onRestartAndInstall, onDismiss } = renderBanner(
      { state: 'downloaded', version: '2.1.0', source: 'manual' },
      { isInstalling: true },
    );

    const installBtn = screen.getByTestId('update-banner-install');
    const laterBtn = screen.getByTestId('update-banner-later');

    expect(installBtn).toHaveTextContent('설치 준비 중…');
    expect(installBtn).toBeDisabled();
    expect(laterBtn).toBeDisabled();

    fireEvent.click(installBtn);
    fireEvent.click(laterBtn);
    expect(onRestartAndInstall).not.toHaveBeenCalled();
    expect(onDismiss).not.toHaveBeenCalled();
  });
});
