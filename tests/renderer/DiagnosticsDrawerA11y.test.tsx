// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { DiagnosticsDrawer } from '../../src/renderer/workbench/DiagnosticsDrawer';
import type { BuildDiagnostic } from '../../src/core/build/DiagnosticsParser';

const SAMPLE_DIAGNOSTICS: BuildDiagnostic[] = [
  {
    stage: 'compile',
    stageLabel: '컴파일',
    severity: 'error',
    message: "expected ';' after expression",
    explanation: '문장 끝에 세미콜론(;)이 빠졌습니다.',
    file: 'src/main.c',
    line: 12,
    column: 5,
    manualSectionId: 'c-syntax',
    quickFix: {
      label: '세미콜론 추가',
      file: 'src/main.c',
      line: 12,
      replacementLine: '  int x = 0;',
    },
  },
];

describe('DiagnosticsDrawer tabs and card accessibility', () => {
  it('connects tablist, tabs, aria-selected, tabpanel, and aria-labelledby', () => {
    render(
      <DiagnosticsDrawer
        isOpen={true}
        activeTab="diag"
        diagnostics={SAMPLE_DIAGNOSTICS}
        rawLog="raw log line"
        preprocessedSource="int main(void) { return 0; }"
        scopeUnlocked={true}
        uartMonitorUnlocked={true}
        canMonitorUnlocked={true}
        plcV2gAnalyzerUnlocked={true}
        onSelectTab={vi.fn()}
        onClose={vi.fn()}
        onSelectDiagnostic={vi.fn()}
      />,
    );

    const tablist = screen.getByRole('tablist');
    const tabs = within(tablist).getAllByRole('tab');
    expect(tabs).toHaveLength(8);

    const diagTab = within(tablist).getByRole('tab', { name: /Auto-Error \/ Diag/i });
    expect(diagTab).toHaveAttribute('aria-selected', 'true');
    expect(diagTab).toHaveAttribute('tabindex', '0');

    const rawTab = within(tablist).getByRole('tab', { name: /Raw Log/i });
    expect(rawTab).toHaveAttribute('aria-selected', 'false');
    expect(rawTab).toHaveAttribute('tabindex', '-1');

    // No unused aria-controls on tabs
    for (const tab of tabs) {
      expect(tab).not.toHaveAttribute('aria-controls');
    }

    const panel = screen.getByRole('tabpanel');
    expect(panel).toHaveAttribute('aria-labelledby', diagTab.id);
  });

  it('supports ArrowLeft/ArrowRight/Home/End roving focus and selection-follows-focus on unlocked tabs', () => {
    const onSelectTab = vi.fn();
    const { rerender } = render(
      <DiagnosticsDrawer
        isOpen={true}
        activeTab="diag"
        diagnostics={[]}
        rawLog=""
        preprocessedSource={null}
        scopeUnlocked={true}
        uartMonitorUnlocked={true}
        canMonitorUnlocked={true}
        plcV2gAnalyzerUnlocked={true}
        onSelectTab={onSelectTab}
        onClose={vi.fn()}
        onSelectDiagnostic={vi.fn()}
      />,
    );

    const tablist = screen.getByRole('tablist');
    const scopeTab = within(tablist).getByRole('tab', { name: /Oscilloscope/i });
    const diagTab = within(tablist).getByRole('tab', { name: /Auto-Error \/ Diag/i });
    const rawTab = within(tablist).getByRole('tab', { name: /Raw Log/i });
    const plcTab = within(tablist).getByRole('tab', { name: /PLC \/ V2G/i });

    act(() => {
      diagTab.focus();
    });
    fireEvent.keyDown(diagTab, { key: 'ArrowRight' });
    expect(rawTab).toHaveFocus();
    expect(onSelectTab).toHaveBeenLastCalledWith('raw');

    rerender(
      <DiagnosticsDrawer
        isOpen={true}
        activeTab="raw"
        diagnostics={[]}
        rawLog=""
        preprocessedSource={null}
        scopeUnlocked={true}
        uartMonitorUnlocked={true}
        canMonitorUnlocked={true}
        plcV2gAnalyzerUnlocked={true}
        onSelectTab={onSelectTab}
        onClose={vi.fn()}
        onSelectDiagnostic={vi.fn()}
      />,
    );

    fireEvent.keyDown(rawTab, { key: 'ArrowLeft' });
    expect(diagTab).toHaveFocus();
    expect(onSelectTab).toHaveBeenLastCalledWith('diag');

    fireEvent.keyDown(diagTab, { key: 'Home' });
    expect(scopeTab).toHaveFocus();
    expect(onSelectTab).toHaveBeenLastCalledWith('scope');

    fireEvent.keyDown(scopeTab, { key: 'ArrowLeft' });
    expect(plcTab).toHaveFocus();
    expect(onSelectTab).toHaveBeenLastCalledWith('plc-v2g');

    fireEvent.keyDown(plcTab, { key: 'ArrowRight' });
    expect(scopeTab).toHaveFocus();
    expect(onSelectTab).toHaveBeenLastCalledWith('scope');

    fireEvent.keyDown(scopeTab, { key: 'End' });
    expect(plcTab).toHaveFocus();
    expect(onSelectTab).toHaveBeenLastCalledWith('plc-v2g');
  });

  it('keeps locked tabs focusable with aria-disabled="true", announces unlock hint, and blocks activation', () => {
    const onSelectTab = vi.fn();
    render(
      <DiagnosticsDrawer
        isOpen={true}
        activeTab="watch"
        diagnostics={[]}
        rawLog=""
        preprocessedSource={null}
        scopeUnlocked={true}
        uartMonitorUnlocked={false}
        canMonitorUnlocked={false}
        plcV2gAnalyzerUnlocked={false}
        onSelectTab={onSelectTab}
        onClose={vi.fn()}
        onSelectDiagnostic={vi.fn()}
      />,
    );

    const watchTab = screen.getByTestId('drawer-tab-watch');
    const uartTab = screen.getByTestId('drawer-tab-uart0');
    expect(uartTab).not.toBeDisabled();
    expect(uartTab).toHaveAttribute('aria-disabled', 'true');
    expect(uartTab).toHaveAttribute('aria-selected', 'false');

    const descId = uartTab.getAttribute('aria-describedby');
    expect(descId).toBeTruthy();
    expect(document.getElementById(descId!)).toHaveTextContent('스테이지 1-4 클리어 시 해금됩니다');

    // ArrowRight from watch lands on locked uart0 without activating it
    act(() => {
      watchTab.focus();
    });
    fireEvent.keyDown(watchTab, { key: 'ArrowRight' });
    expect(uartTab).toHaveFocus();
    expect(onSelectTab).not.toHaveBeenCalled();
    expect(screen.getByTestId('drawer-locked-hint')).toHaveTextContent(
      '스테이지 1-4 클리어 시 해금됩니다',
    );

    // Click, Enter, and Space are blocked on locked tab
    fireEvent.click(uartTab);
    fireEvent.keyDown(uartTab, { key: 'Enter' });
    fireEvent.keyDown(uartTab, { key: ' ' });
    fireEvent.keyUp(uartTab, { key: ' ' });
    expect(onSelectTab).not.toHaveBeenCalled();

    // Blur outside tablist resets roving focus to activeTab and hides hint
    fireEvent.blur(uartTab, { relatedTarget: document.body });
    expect(watchTab).toHaveAttribute('tabindex', '0');
    expect(uartTab).toHaveAttribute('tabindex', '-1');
    expect(screen.queryByTestId('drawer-locked-hint')).not.toBeInTheDocument();
  });

  it('renders diagnostic card as semantic article with native button jump trigger and no nested buttons', () => {
    const onSelectDiagnostic = vi.fn();
    const onOpenManualSection = vi.fn();
    const onApplyQuickFix = vi.fn();

    render(
      <DiagnosticsDrawer
        isOpen={true}
        activeTab="diag"
        diagnostics={SAMPLE_DIAGNOSTICS}
        rawLog=""
        preprocessedSource={null}
        onSelectTab={vi.fn()}
        onClose={vi.fn()}
        onSelectDiagnostic={onSelectDiagnostic}
        onOpenManualSection={onOpenManualSection}
        onApplyQuickFix={onApplyQuickFix}
      />,
    );

    const card = screen.getByTestId('diagnostic-card-0');
    expect(card.tagName).toBe('ARTICLE');
    expect(card).not.toHaveAttribute('role', 'button');

    const jumpBtn = within(card).getByTestId('diagnostic-card-jump-0');
    expect(jumpBtn.tagName).toBe('BUTTON');
    expect(jumpBtn).toHaveAttribute('type', 'button');
    // No nested interactive elements inside native button
    expect(jumpBtn.querySelector('button, a')).toBeNull();

    // Native button click triggers diagnostic navigation
    fireEvent.click(jumpBtn);
    expect(onSelectDiagnostic).toHaveBeenCalledTimes(1);
    expect(onSelectDiagnostic).toHaveBeenCalledWith(SAMPLE_DIAGNOSTICS[0]);

    // Clicking card body outside nested buttons still navigates
    fireEvent.click(card.querySelector('.cc-diag-explain')!);
    expect(onSelectDiagnostic).toHaveBeenCalledTimes(2);

    // Nested manual and quick-fix buttons do NOT trigger card navigation
    fireEvent.click(within(card).getByTestId('diagnostic-manual-link-0'));
    expect(onOpenManualSection).toHaveBeenCalledWith('c-syntax');
    expect(onSelectDiagnostic).toHaveBeenCalledTimes(2);

    fireEvent.click(within(card).getByTestId('diagnostic-quickfix-0'));
    expect(onApplyQuickFix).toHaveBeenCalledWith(SAMPLE_DIAGNOSTICS[0].quickFix);
    expect(onSelectDiagnostic).toHaveBeenCalledTimes(2);
  });

  it('falls back to diag tab for aria-selected and tabpanel aria-labelledby when activeTab is locked', () => {
    render(
      <DiagnosticsDrawer
        isOpen={true}
        activeTab="uart0"
        diagnostics={[]}
        rawLog=""
        preprocessedSource={null}
        uartMonitorUnlocked={false}
        onSelectTab={vi.fn()}
        onClose={vi.fn()}
        onSelectDiagnostic={vi.fn()}
      />,
    );

    const diagTab = screen.getByRole('tab', { name: /Auto-Error \/ Diag/i });
    const uartTab = screen.getByTestId('drawer-tab-uart0');
    const panel = screen.getByRole('tabpanel');

    expect(uartTab).toHaveAttribute('aria-disabled', 'true');
    expect(uartTab).toHaveAttribute('aria-selected', 'false');
    expect(diagTab).toHaveAttribute('aria-selected', 'true');
    expect(diagTab).toHaveAttribute('tabindex', '0');
    expect(panel).toHaveAttribute('aria-labelledby', diagTab.id);
    expect(panel).toHaveTextContent('빌드 오류가 없습니다.');
  });

  it('clears stale focusedTab and locked hint when drawer closes without blur', () => {
    const props = {
      activeTab: 'watch' as const,
      diagnostics: [],
      rawLog: '',
      preprocessedSource: null,
      scopeUnlocked: true,
      uartMonitorUnlocked: false,
      onSelectTab: vi.fn(),
      onClose: vi.fn(),
      onSelectDiagnostic: vi.fn(),
    };
    const { rerender } = render(<DiagnosticsDrawer isOpen={true} {...props} />);

    const uartTab = screen.getByTestId('drawer-tab-uart0');
    act(() => {
      uartTab.focus();
    });
    expect(screen.getByTestId('drawer-locked-hint')).toBeInTheDocument();

    // Close and reopen without blur event firing
    rerender(<DiagnosticsDrawer isOpen={false} {...props} />);
    rerender(<DiagnosticsDrawer isOpen={true} {...props} />);

    expect(screen.queryByTestId('drawer-locked-hint')).not.toBeInTheDocument();
    expect(screen.getByTestId('drawer-tab-watch')).toHaveAttribute('tabindex', '0');
    expect(screen.getByTestId('drawer-tab-uart0')).toHaveAttribute('tabindex', '-1');
  });
});
