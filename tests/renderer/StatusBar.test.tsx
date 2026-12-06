// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StatusBar } from '../../src/renderer/workbench/StatusBar';

describe('StatusBar', () => {
  it('renders static version label on the right without an update trigger button', () => {
    render(
      <StatusBar
        stageId="1-1"
        simStatus="idle"
        diagnosticCount={0}
        memoryUsage={null}
        onClickDiagnostics={vi.fn()}
        appVersion="2.0.0"
      />,
    );

    const versionLabel = screen.getByTestId('status-bar-version');
    expect(versionLabel).toHaveTextContent('v2.0.0');
    expect(versionLabel.tagName).not.toBe('BUTTON');
    expect(screen.queryByTestId('status-bar-update-btn')).not.toBeInTheDocument();
  });
});
