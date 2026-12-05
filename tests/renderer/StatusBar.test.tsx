// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { StatusBar } from '../../src/renderer/workbench/StatusBar';

describe('StatusBar', () => {
  it('renders version trigger button on the right, spinner while checking, and Update badge when downloaded', () => {
    const onClickCheckUpdates = vi.fn();
    const { rerender } = render(
      <StatusBar
        stageId="1-1"
        simStatus="idle"
        diagnosticCount={0}
        memoryUsage={null}
        onClickDiagnostics={vi.fn()}
        appVersion="2.0.0"
        updateStatus={{ state: 'idle' }}
        onClickCheckUpdates={onClickCheckUpdates}
      />,
    );

    const versionBtn = screen.getByTestId('status-bar-update-btn');
    expect(versionBtn).toHaveTextContent('v2.0.0');
    expect(screen.queryByTestId('status-bar-update-spinner')).not.toBeInTheDocument();
    expect(screen.queryByTestId('status-bar-update-badge')).not.toBeInTheDocument();

    fireEvent.click(versionBtn);
    expect(onClickCheckUpdates).toHaveBeenCalledTimes(1);

    rerender(
      <StatusBar
        stageId="1-1"
        simStatus="idle"
        diagnosticCount={0}
        memoryUsage={null}
        onClickDiagnostics={vi.fn()}
        appVersion="2.0.0"
        updateStatus={{ state: 'checking', source: 'manual' }}
        onClickCheckUpdates={onClickCheckUpdates}
      />,
    );
    expect(screen.getByTestId('status-bar-update-spinner')).toBeInTheDocument();
    expect(screen.queryByTestId('status-bar-update-badge')).not.toBeInTheDocument();

    rerender(
      <StatusBar
        stageId="1-1"
        simStatus="idle"
        diagnosticCount={0}
        memoryUsage={null}
        onClickDiagnostics={vi.fn()}
        appVersion="2.0.0"
        updateStatus={{ state: 'downloaded', version: '2.1.0', source: 'auto' }}
        onClickCheckUpdates={onClickCheckUpdates}
      />,
    );
    expect(screen.queryByTestId('status-bar-update-spinner')).not.toBeInTheDocument();
    expect(screen.getByTestId('status-bar-update-badge')).toHaveTextContent('Update');
  });
});
