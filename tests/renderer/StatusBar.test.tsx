// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StatusBar } from '../../src/renderer/workbench/StatusBar';
import type { AppUpdateStatus } from '../../src/main/ipcContract';

describe('StatusBar', () => {
  it('does not render version label or update trigger button', () => {
    render(
      <StatusBar
        stageId="1-1"
        simStatus="idle"
        diagnosticCount={0}
        memoryUsage={null}
        onClickDiagnostics={vi.fn()}
      />,
    );

    expect(screen.queryByTestId('status-bar-version')).not.toBeInTheDocument();
    expect(screen.queryByTestId('status-bar-update-btn')).not.toBeInTheDocument();
    expect(screen.queryByTestId('status-bar-update-indicator')).not.toBeInTheDocument();
  });

  it.each<{ status: AppUpdateStatus; expectedText: string }>([
    { status: { state: 'checking', source: 'auto' }, expectedText: '업데이트 확인 중…' },
    {
      status: { state: 'available', version: '2.4.0', source: 'auto' },
      expectedText: '업데이트 다운로드 준비 중…',
    },
    {
      status: { state: 'downloading', version: '2.4.0', percent: 42.6, source: 'auto' },
      expectedText: '업데이트 다운로드 중… (43%)',
    },
  ])(
    'shows compact background update indicator when source is auto and state is $status.state',
    ({ status, expectedText }) => {
      render(
        <StatusBar
          stageId="1-1"
          simStatus="idle"
          diagnosticCount={0}
          memoryUsage={null}
          onClickDiagnostics={vi.fn()}
          updateStatus={status}
        />,
      );

      const indicator = screen.getByTestId('status-bar-update-indicator');
      expect(indicator).toHaveTextContent(expectedText);
    },
  );

  it.each<AppUpdateStatus>([
    { state: 'idle' },
    { state: 'checking', source: 'manual' },
    { state: 'available', version: '2.4.0', source: 'manual' },
    { state: 'downloading', version: '2.4.0', percent: 50, source: 'manual' },
    { state: 'downloaded', version: '2.4.0', source: 'auto' },
    { state: 'up-to-date', currentVersion: '2.3.0', source: 'auto' },
    { state: 'error', message: 'network', source: 'auto' },
    { state: 'unsupported', reason: 'not-packaged', source: 'auto' },
  ])(
    'hides background update indicator when source is not auto or state is $state',
    (status) => {
      render(
        <StatusBar
          stageId="1-1"
          simStatus="idle"
          diagnosticCount={0}
          memoryUsage={null}
          onClickDiagnostics={vi.fn()}
          updateStatus={status}
        />,
      );

      expect(screen.queryByTestId('status-bar-update-indicator')).not.toBeInTheDocument();
    },
  );
});
