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

function stubBriefingScrollRects(initialBtnTop: number) {
  const briefingPanel = screen.getByTestId('mission-briefing-panel');
  const briefingBody = briefingPanel.querySelector('.cc-briefing-body') as HTMLElement;
  const targetBtn = screen.getByTestId('briefing-gpio-doc-btn');

  let btnTop = initialBtnTop;
  briefingBody.getBoundingClientRect = () =>
    ({ top: 80, left: 48, width: 260, height: 300, right: 308, bottom: 380, x: 48, y: 80, toJSON: () => ({}) }) as DOMRect;
  targetBtn.getBoundingClientRect = () =>
    ({ top: btnTop, left: 68, width: 200, height: 36, right: 268, bottom: btnTop + 36, x: 68, y: btnTop, toJSON: () => ({}) }) as DOMRect;

  return {
    briefingBody,
    targetBtn,
    setBtnTop(nextTop: number) {
      btnTop = nextTop;
    },
  };
}

describe('Stage 0-1 Spotlight Walkthrough (WorkbenchShell)', () => {
  it('opens Briefing by default and shows welcome orientation card on Stage 0-1, and does not auto-show on Stage 1-1', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('spotlight-overlay')).toBeInTheDocument();
      expect(screen.getByTestId('mission-briefing-panel')).toBeInTheDocument();
    });

    const overlay = screen.getByTestId('spotlight-overlay');
    expect(overlay).toHaveAttribute('data-phase', 'welcome');
    const welcomeCard = screen.getByTestId('spotlight-welcome-card');
    expect(welcomeCard).toHaveTextContent(/STATUS LED/);
    expect(welcomeCard).toHaveTextContent(/왼쪽/);
    expect(welcomeCard).toHaveTextContent(/중앙/);
    expect(welcomeCard).toHaveTextContent(/오른쪽/);
    expect(screen.getByTestId('spotlight-start-btn')).toHaveTextContent(/가이드 시작하기/);
    expect(screen.getByTestId('spotlight-hide-btn')).toHaveTextContent(/투어 숨기기/);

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

  it('transitions through welcome -> 7 Stage 0-1 steps from STATUS LED inspection to Verify pass', async () => {
    const bridge = createInMemoryWorkspaceBridge(new NativeCompilerToolchain());
    render(<WorkbenchShell bridge={bridge} />);

    // Welcome card -> Step 0: inspect-target-led
    await waitFor(() => {
      expect(screen.getByTestId('spotlight-welcome-card')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('spotlight-start-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
        'data-step-id',
        'inspect-target-led',
      );
      expect(screen.getByTestId('spotlight-tooltip')).toHaveTextContent(/1\.\s*목표 부품 STATUS LED 확인/);
    });

    // Switch left sidebar away from briefing to verify Step 1 auto-opens Briefing
    fireEvent.click(screen.getByTestId('activity-bar-explorer'));
    await waitFor(() => {
      expect(screen.queryByTestId('mission-briefing-panel')).not.toBeInTheDocument();
    });

    // Step 0 -> Step 1: read-briefing (auto-opens Briefing)
    fireEvent.click(screen.getByTestId('spotlight-next-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
        'data-step-id',
        'read-briefing',
      );
      expect(screen.getByTestId('mission-briefing-panel')).toBeInTheDocument();
      expect(screen.getByTestId('spotlight-tooltip')).toHaveTextContent(/2\.\s*미션 브리핑 전체 읽기/);
    });

    // Step 1 -> Step 2: open-gpio-doc
    fireEvent.click(screen.getByTestId('spotlight-next-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
        'data-step-id',
        'open-gpio-doc',
      );
      expect(screen.getByTestId('spotlight-tooltip')).toHaveTextContent(/3\.\s*GPIO 데이터시트 바로가기 클릭/);
    });

    // Step 2 -> Step 3: click GPIO datasheet shortcut
    fireEvent.click(screen.getByTestId('briefing-gpio-doc-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
        'data-step-id',
        'inspect-gpio-pin1',
      );
      expect(screen.getByTestId('gpio-bit-diagram-DIR')).toBeInTheDocument();
    });

    // Step 3 -> Step 4: click Next button in spotlight bubble
    fireEvent.click(screen.getByTestId('spotlight-next-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
        'data-step-id',
        'write-pin1-code',
      );
      expect(screen.getByTestId('codemirror-editor')).toBeInTheDocument();
    });

    // Step 4 -> Step 5: write Pin 1 DIR + OUT code in src/main.c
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

    // Step 5 -> Step 6: click Sandbox Run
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

    // Step 6 -> Completed: click Verify and pass
    fireEvent.click(screen.getByTestId('verify-btn'));
      await waitFor(
        () => {
          expect(screen.queryByTestId('spotlight-overlay')).not.toBeInTheDocument();
        },
        { timeout: 5000 },
      );
    },
    15000,
  );

  it('supports "← 이전" (including Step 0 -> welcome), "투어 숨기기", and "🔦 스포트라이트 가이드 다시 켜기" resume controls', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('spotlight-welcome-card')).toBeInTheDocument();
    });

    // Start steps -> Step 0 (inspect-target-led)
    fireEvent.click(screen.getByTestId('spotlight-start-btn'));
    expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
      'data-step-id',
      'inspect-target-led',
    );

    // "← 이전" from Step 0 returns to welcome card
    fireEvent.click(screen.getByTestId('spotlight-prev-btn'));
    expect(screen.getByTestId('spotlight-welcome-card')).toBeInTheDocument();

    // Advance to Step 2 (open-gpio-doc) -> Step 3 (inspect-gpio-pin1)
    fireEvent.click(screen.getByTestId('spotlight-start-btn'));
    fireEvent.click(screen.getByTestId('spotlight-next-btn')); // -> read-briefing
    fireEvent.click(screen.getByTestId('spotlight-next-btn')); // -> open-gpio-doc
    fireEvent.click(await screen.findByTestId('briefing-gpio-doc-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
        'data-step-id',
        'inspect-gpio-pin1',
      );
    });

    // Go back with "← 이전" to open-gpio-doc
    fireEvent.click(screen.getByTestId('spotlight-prev-btn'));
    expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
      'data-step-id',
      'open-gpio-doc',
    );

    // Resize window should NOT bounce back to inspect-gpio-pin1
    fireEvent(window, new Event('resize'));
    expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
      'data-step-id',
      'open-gpio-doc',
    );

    // Clicking GPIO doc shortcut again advances to inspect-gpio-pin1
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

    // Top HUD shows "스포트라이트 가이드 다시 켜기" with monochrome spotlight SVG
    const resumeBtn = screen.getByTestId('spotlight-resume-btn');
    expect(resumeBtn).toHaveTextContent(/^스포트라이트 가이드 다시 켜기$/);
    expect(resumeBtn.querySelector('svg[data-icon="spotlight"][aria-hidden="true"]')).not.toBeNull();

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

    let cmContent: HTMLElement | null = null;
    await waitFor(() => {
      expect(screen.getByTestId('spotlight-welcome-card')).toBeInTheDocument();
      cmContent = screen.getByTestId('codemirror-editor').querySelector('.cm-content');
      expect(cmContent).not.toBeNull();
    });

    const view = EditorView.findFromDOM(cmContent!)!;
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
    },
    15000,
  );

  it('preserves saved leftSidebar view on restore, and auto-opens Briefing on stage switch', async () => {
    const baseBridge = createInMemoryWorkspaceBridge();
    const savedExplorerBridge: WorkspaceBridgeApi = {
      ...baseBridge,
      loadWorkspace: async (viewport) => {
        const snap = await baseBridge.loadWorkspace(viewport);
        return {
          ...snap,
          layout: {
            ...createDefaultDockedWorkbenchLayout(viewport),
            activeStageId: '1-1',
            leftSidebar: {
              view: 'explorer',
              isOpen: true,
              width: 260,
            },
          },
          stageProgress: {
            '0-1': { status: 'cleared', clearedAt: '2026-01-01T00:00:00.000Z' },
          },
        };
      },
    };

    render(<WorkbenchShell bridge={savedExplorerBridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('explorer-sidebar')).toBeInTheDocument();
    });

    // Switch stage via Tech Tree -> should auto-open Briefing
    fireEvent.click(screen.getByRole('button', { name: 'Tech Tree & Cert' }));
    await waitFor(() => {
      expect(screen.getByTestId('tech-tree-overlay')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('tech-node-0-1'));
    fireEvent.click(screen.getByTestId('tech-inspector-go-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('mission-briefing-panel')).toBeInTheDocument();
    });
  });

  it('tracks nested scroll in real time without transition lag and clips cutout to container bounds', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('spotlight-welcome-card')).toBeInTheDocument();
    });

    // Advance to Step 2 (open-gpio-doc) targeting briefing-gpio-doc-btn inside mission-briefing-panel
    fireEvent.click(screen.getByTestId('spotlight-start-btn'));
    fireEvent.click(screen.getByTestId('spotlight-next-btn'));
    fireEvent.click(screen.getByTestId('spotlight-next-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
        'data-step-id',
        'open-gpio-doc',
      );
    });

    const { briefingBody, setBtnTop } = stubBriefingScrollRects(160);

    // Trigger resize to pick up stubbed initial rects
    fireEvent(window, new Event('resize'));
    expect(screen.getByTestId('spotlight-cutout')).toHaveStyle({ top: '154px', height: '48px' });

    // Scroll so target is partially clipped at bottom edge (360..396 vs container bottom 380)
    setBtnTop(360);
    fireEvent.scroll(briefingBody);

    const overlay = screen.getByTestId('spotlight-overlay');
    expect(overlay).toHaveClass('is-scrolling');
    expect(overlay).toHaveAttribute('data-target-visibility', 'clipped');
    expect(screen.getByTestId('spotlight-cutout')).toHaveStyle({
      top: '354px',
      height: '26px',
    });
  });

  it('hides cutout and shows [↓ 하이라이트된 위치로 이동] when out-of-bounds, and restores cutout on click', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('spotlight-welcome-card')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('spotlight-start-btn'));
    fireEvent.click(screen.getByTestId('spotlight-next-btn'));
    fireEvent.click(screen.getByTestId('spotlight-next-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
        'data-step-id',
        'open-gpio-doc',
      );
    });

    const { briefingBody, targetBtn, setBtnTop } = stubBriefingScrollRects(160);

    const scrollIntoViewCalls: Array<ScrollIntoViewOptions | boolean | undefined> = [];
    targetBtn.scrollIntoView = (arg?: ScrollIntoViewOptions | boolean) => {
      scrollIntoViewCalls.push(arg);
      setBtnTop(220);
      fireEvent.scroll(briefingBody);
    };

    // Scroll so target is completely outside the container (below 380)
    setBtnTop(440);
    fireEvent.scroll(briefingBody);

    expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
      'data-target-visibility',
      'out-of-bounds',
    );
    expect(screen.queryByTestId('spotlight-cutout')).not.toBeInTheDocument();
    const scrollBackBtn = screen.getByTestId('spotlight-scroll-to-target-btn');
    expect(scrollBackBtn).toHaveTextContent('↓ 하이라이트된 위치로 이동');

    // Click scroll-back button -> scrolls target into view and restores cutout
    fireEvent.click(scrollBackBtn);
    expect(scrollIntoViewCalls).toEqual([{ behavior: 'smooth', block: 'nearest' }]);
    expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
      'data-target-visibility',
      'visible',
    );
    expect(screen.getByTestId('spotlight-cutout')).toBeInTheDocument();
    expect(screen.queryByTestId('spotlight-scroll-to-target-btn')).not.toBeInTheDocument();
  });

  it('auto-scrolls off-screen target into view on step transition without fighting subsequent user scroll', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('spotlight-welcome-card')).toBeInTheDocument();
    });

    // Advance to Step 1 (read-briefing)
    fireEvent.click(screen.getByTestId('spotlight-start-btn'));
    fireEvent.click(screen.getByTestId('spotlight-next-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
        'data-step-id',
        'read-briefing',
      );
    });

    const { briefingBody, targetBtn: gpioBtn, setBtnTop } = stubBriefingScrollRects(440);

    const autoScrollCalls: Array<ScrollIntoViewOptions | boolean | undefined> = [];
    gpioBtn.scrollIntoView = (arg?: ScrollIntoViewOptions | boolean) => {
      autoScrollCalls.push(arg);
      setBtnTop(320);
      fireEvent.scroll(briefingBody);
    };

    // Transition to Step 2 (open-gpio-doc) -> should auto-scroll gpioBtn into view
    fireEvent.click(screen.getByTestId('spotlight-next-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
        'data-step-id',
        'open-gpio-doc',
      );
      expect(autoScrollCalls).toEqual([{ behavior: 'smooth', block: 'nearest' }]);
    });

    // Subsequent user scroll away should NOT trigger another auto-scroll
    setBtnTop(460);
    fireEvent.scroll(briefingBody);
    expect(autoScrollCalls).toHaveLength(1);
    expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
      'data-target-visibility',
      'out-of-bounds',
    );
  });

  it('toggles side-by-side 2-pane split in Step 4 & Step 5 and preserves datasheet pane across Step 4 -> Step 5', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('spotlight-welcome-card')).toBeInTheDocument();
    });

    // Step 0 -> Step 1 -> Step 2 (no split toggle button on earlier steps)
    fireEvent.click(screen.getByTestId('spotlight-start-btn'));
    expect(screen.queryByTestId('spotlight-split-toggle-btn')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('spotlight-next-btn')); // read-briefing
    fireEvent.click(screen.getByTestId('spotlight-next-btn')); // open-gpio-doc
    expect(screen.queryByTestId('spotlight-split-toggle-btn')).not.toBeInTheDocument();

    // Open GPIO datasheet -> Step 4 (inspect-gpio-pin1)
    fireEvent.click(await screen.findByTestId('briefing-gpio-doc-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
        'data-step-id',
        'inspect-gpio-pin1',
      );
    });

    // Initially single-pane: button shows "◫ 코드와 나란히 보기"
    expect(screen.queryByTestId('editor-pane-secondary')).not.toBeInTheDocument();
    expect(screen.getByTestId('spotlight-split-toggle-btn')).toHaveTextContent('◫ 코드와 나란히 보기');

    // Click to split: primary = src/main.c, secondary = mcu-gpio datasheet
    fireEvent.click(screen.getByTestId('spotlight-split-toggle-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('editor-pane-secondary')).toBeInTheDocument();
    });
    expect(screen.getByTestId('editor-pane-primary')).toHaveTextContent('src/main.c');
    expect(screen.getByTestId('editor-doc-view-secondary')).toBeInTheDocument();
    expect(screen.getByTestId('gpio-bit-diagram-DIR')).toBeInTheDocument();
    expect(screen.getByTestId('spotlight-split-toggle-btn')).toHaveTextContent('◫ 단일 탭으로 합치기');

    // Click merge in Step 4 -> collapses to single pane keeping mcu-gpio datasheet active
    fireEvent.click(screen.getByTestId('spotlight-split-toggle-btn'));
    await waitFor(() => {
      expect(screen.queryByTestId('editor-pane-secondary')).not.toBeInTheDocument();
    });
    expect(screen.getByTestId('editor-doc-view-primary')).toBeInTheDocument();
    expect(screen.getByTestId('gpio-bit-diagram-DIR')).toBeInTheDocument();
    expect(screen.getByTestId('spotlight-split-toggle-btn')).toHaveTextContent('◫ 코드와 나란히 보기');

    // Split again in Step 4, then advance to Step 5 (write-pin1-code) -> secondary datasheet stays open, primary main.c is active
    fireEvent.click(screen.getByTestId('spotlight-split-toggle-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('editor-pane-secondary')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('spotlight-next-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
        'data-step-id',
        'write-pin1-code',
      );
    });
    expect(screen.getByTestId('editor-pane-secondary')).toBeInTheDocument();
    expect(screen.getByTestId('editor-doc-view-secondary')).toBeInTheDocument();
    expect(screen.getByTestId('codemirror-editor')).toBeInTheDocument();
    expect(screen.getByTestId('editor-pane-primary')).toHaveClass('is-active-pane');
    expect(screen.getByTestId('spotlight-split-toggle-btn')).toHaveTextContent('◫ 단일 탭으로 합치기');

    // Click merge in Step 5 -> collapses to single pane keeping src/main.c active
    fireEvent.click(screen.getByTestId('spotlight-split-toggle-btn'));
    await waitFor(() => {
      expect(screen.queryByTestId('editor-pane-secondary')).not.toBeInTheDocument();
    });
    expect(screen.getByTestId('codemirror-editor')).toBeInTheDocument();
    expect(screen.getByTestId('spotlight-split-toggle-btn')).toHaveTextContent('◫ 코드와 나란히 보기');

    // Click split in Step 5 -> re-opens secondary mcu-gpio while keeping primary active on src/main.c
    fireEvent.click(screen.getByTestId('spotlight-split-toggle-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('editor-pane-secondary')).toBeInTheDocument();
    });
    expect(screen.getByTestId('editor-pane-primary')).toHaveClass('is-active-pane');
    expect(screen.getByTestId('codemirror-editor')).toBeInTheDocument();
    expect(screen.getByTestId('editor-doc-view-secondary')).toBeInTheDocument();
  });

  it('measures rendered tooltip height in Step 5 so tall tooltips avoid bottom viewport clipping and editor overlap', async () => {
    const origInnerWidth = window.innerWidth;
    const origInnerHeight = window.innerHeight;
    Object.defineProperty(window, 'innerWidth', { value: 1440, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 816, configurable: true });

    try {
      const bridge = createInMemoryWorkspaceBridge();
      render(<WorkbenchShell bridge={bridge} />);

      await waitFor(() => {
        expect(screen.getByTestId('spotlight-welcome-card')).toBeInTheDocument();
      });
      fireEvent.click(screen.getByTestId('spotlight-start-btn'));
      fireEvent.click(screen.getByTestId('spotlight-next-btn'));
      fireEvent.click(screen.getByTestId('spotlight-next-btn'));
      fireEvent.click(screen.getByTestId('briefing-gpio-doc-btn'));
      await waitFor(() => {
        expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
          'data-step-id',
          'inspect-gpio-pin1',
        );
      });
      fireEvent.click(screen.getByTestId('spotlight-next-btn'));
      await waitFor(() => {
        expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute(
          'data-step-id',
          'write-pin1-code',
        );
      });

      const editorEl = screen.getByTestId('codemirror-editor');
      const tooltipEl = screen.getByTestId('spotlight-tooltip');
      editorEl.getBoundingClientRect = () =>
        ({
          top: 108,
          left: 304,
          width: 796,
          height: 480,
          right: 1100,
          bottom: 588,
          x: 304,
          y: 108,
          toJSON: () => ({}),
        }) as DOMRect;
      tooltipEl.getBoundingClientRect = () =>
        ({
          top: 0,
          left: 0,
          width: 316,
          height: 260,
          right: 316,
          bottom: 260,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        }) as DOMRect;

      act(() => {
        window.dispatchEvent(new Event('resize'));
      });

      await waitFor(() => {
        expect(tooltipEl).toHaveClass('is-right');
      });
      const top = Number.parseFloat(tooltipEl.style.top);
      expect(top + 260).toBeLessThanOrEqual(816 - 12);
    } finally {
      Object.defineProperty(window, 'innerWidth', { value: origInnerWidth, configurable: true });
      Object.defineProperty(window, 'innerHeight', { value: origInnerHeight, configurable: true });
    }
  });
});
