// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { EditorView } from '@codemirror/view';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { createDefaultDockedWorkbenchLayout } from '../../src/core/persistence/DockedWorkbenchLayout';
import { STAGE_1_1_STARTER_MAIN_C } from '../../src/core/starter/starterFiles';
import type { WorkspaceBridgeApi } from '../../src/main/ipcContract';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';

const STAGE_0_1_SOLUTION = `#include <stdint.h>
#include <stdbool.h>

#define GPIO_DIR (*(volatile uint32_t *)0x40001000u)
#define GPIO_OUT (*(volatile uint32_t *)0x40001004u)

void tutorial_turn_on_status_led(void) {
  GPIO_DIR |= (1u << 1);
  GPIO_OUT |= (1u << 1);
}

int main(void) {
  tutorial_turn_on_status_led();
  while (1) {
  }
  return 0;
}
`;

describe('Stage 0-1 Spotlight Walkthrough (WorkbenchShell)', () => {
  it('activates Spotlight on Stage 0-1 entry with backdrop and cutout, and does not auto-show on Stage 1-1', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('spotlight-overlay')).toBeInTheDocument();
    });

    const overlay = screen.getByTestId('spotlight-overlay');
    expect(overlay).toHaveAttribute('data-step-id', 'open-gpio-doc');
    expect(screen.getByTestId('spotlight-backdrop')).toBeInTheDocument();
    expect(screen.getByTestId('spotlight-cutout')).toBeInTheDocument();
    expect(screen.getByTestId('spotlight-tooltip')).toHaveTextContent(/1\.\s*GPIO 데이터시트 열기/);

    unmount();

    // Stage 1-1 should NOT auto-show Spotlight
    const baseBridge = createInMemoryWorkspaceBridge();
    const stage11Bridge: WorkspaceBridgeApi = {
      ...baseBridge,
      loadWorkspace: async (viewport) => {
        const snap = await baseBridge.loadWorkspace(viewport);
        return {
          ...snap,
          playerFiles: [{ path: 'src/main.c', content: STAGE_1_1_STARTER_MAIN_C, mtimeSeq: 1 }],
          layout: {
            ...createDefaultDockedWorkbenchLayout(viewport),
            activeStageId: '1-1',
          },
          stageProgress: {
            '0-1': { status: 'cleared', clearedAt: '2026-01-01T00:00:00.000Z' },
          },
        };
      },
    };

    render(<WorkbenchShell bridge={stage11Bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });

    expect(screen.queryByTestId('spotlight-overlay')).not.toBeInTheDocument();
    expect(screen.queryByTestId('spotlight-resume-btn')).not.toBeInTheDocument();
  });

  it('auto-transitions through all 5 Stage 0-1 steps from GPIO doc open to Verify pass', async () => {
    const bridge = createInMemoryWorkspaceBridge(new NativeCompilerToolchain());
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
        'data-step-id',
        'open-gpio-doc',
      );
    });

    // Step 0 -> Step 1: open Briefing and click GPIO datasheet shortcut
    fireEvent.click(screen.getByTestId('activity-bar-briefing'));
    await waitFor(() => {
      expect(screen.getByTestId('briefing-gpio-doc-btn')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('briefing-gpio-doc-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
        'data-step-id',
        'inspect-gpio-pin1',
      );
      expect(screen.getByTestId('gpio-bit-diagram-DIR')).toBeInTheDocument();
    });

    // Step 1 -> Step 2: click Next button in spotlight bubble
    fireEvent.click(screen.getByTestId('spotlight-next-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
        'data-step-id',
        'write-pin1-code',
      );
      expect(screen.getByTestId('codemirror-editor')).toBeInTheDocument();
    });

    // Step 2 -> Step 3: write Pin 1 DIR + OUT code in src/main.c
    const cmContent = screen.getByTestId('codemirror-editor').querySelector('.cm-content');
    const view = EditorView.findFromDOM(cmContent as HTMLElement)!;
    act(() => {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: STAGE_0_1_SOLUTION },
      });
    });

    await waitFor(() => {
      expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
        'data-step-id',
        'run-sandbox',
      );
    });

    // Step 3 -> Step 4: click Sandbox Run
    fireEvent.click(screen.getByTestId('sandbox-run-btn'));
    await waitFor(
      () => {
        expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
          'data-step-id',
          'submit-verify',
        );
      },
      { timeout: 5000 },
    );

    // Step 4 -> Completed: click Verify and pass
    fireEvent.click(screen.getByTestId('verify-btn'));
    await waitFor(
      () => {
        expect(screen.queryByTestId('spotlight-overlay')).not.toBeInTheDocument();
      },
      { timeout: 5000 },
    );
  });

  it('supports "← 이전", "투어 숨기기", and "🔦 스포트라이트 가이드 다시 켜기" resume controls', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
        'data-step-id',
        'open-gpio-doc',
      );
    });
    expect(screen.queryByTestId('spotlight-prev-btn')).not.toBeInTheDocument();

    // Advance to Step 1
    fireEvent.click(screen.getByTestId('activity-bar-briefing'));
    fireEvent.click(await screen.findByTestId('briefing-gpio-doc-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
        'data-step-id',
        'inspect-gpio-pin1',
      );
    });

    // Go back with "← 이전"
    fireEvent.click(screen.getByTestId('spotlight-prev-btn'));
    expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
      'data-step-id',
      'open-gpio-doc',
    );

    // Resize window should NOT bounce back to Step 1
    fireEvent(window, new Event('resize'));
    expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
      'data-step-id',
      'open-gpio-doc',
    );

    // Clicking GPIO doc shortcut again advances to Step 1
    fireEvent.click(screen.getByTestId('activity-bar-briefing'));
    fireEvent.click(await screen.findByTestId('briefing-gpio-doc-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
        'data-step-id',
        'inspect-gpio-pin1',
      );
    });

    // Hide tour with "투어 숨기기"
    fireEvent.click(screen.getByTestId('spotlight-hide-btn'));
    expect(screen.queryByTestId('spotlight-overlay')).not.toBeInTheDocument();

    // Top HUD shows "🔦 스포트라이트 가이드 다시 켜기"
    const resumeBtn = screen.getByTestId('spotlight-resume-btn');
    expect(resumeBtn).toHaveTextContent('🔦 스포트라이트 가이드 다시 켜기');

    // Resume tour at the same step
    fireEvent.click(resumeBtn);
    expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
      'data-step-id',
      'inspect-gpio-pin1',
    );
    expect(screen.queryByTestId('spotlight-resume-btn')).not.toBeInTheDocument();
  });

  it('completes the Spotlight tour if Stage 0-1 Verify passes directly from an earlier step', async () => {
    const bridge = createInMemoryWorkspaceBridge(new NativeCompilerToolchain());
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
        'data-step-id',
        'open-gpio-doc',
      );
    });

    const cmContent = screen.getByTestId('codemirror-editor').querySelector('.cm-content');
    const view = EditorView.findFromDOM(cmContent as HTMLElement)!;
    act(() => {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: STAGE_0_1_SOLUTION },
      });
    });

    fireEvent.click(screen.getByTestId('verify-btn'));
    await waitFor(
      () => {
        expect(screen.queryByTestId('spotlight-overlay')).not.toBeInTheDocument();
      },
      { timeout: 5000 },
    );
  });
});
