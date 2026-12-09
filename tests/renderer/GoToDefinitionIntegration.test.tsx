// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';

afterEach(() => {
  cleanup();
});

async function createMultiFileBridge() {
  const bridge = createInMemoryWorkspaceBridge();
  const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
  await bridge.saveWorkspace({
    ...initial,
    layout: {
      ...initial.layout,
      activeStageId: '1-4',
    },
    playerFiles: [
      {
        path: 'src/main.c',
        content: `#include <mcu.h>
#include "hal_led.h"

int main(void) {
  hal_led_on();
  return 0;
}
`,
        mtimeSeq: 10,
      },
      {
        path: 'include/hal_led.h',
        content: `#ifndef _HAL_LED_H
#define _HAL_LED_H
void hal_led_on(void);
#endif
`,
        mtimeSeq: 10,
      },
      {
        path: 'src/hal_led.c',
        content: `#include "hal_led.h"

void hal_led_on(void) {
  // turn on LED
}
`,
        mtimeSeq: 10,
      },
    ],
  });
  return bridge;
}

describe('WorkbenchShell Go to Definition integration', () => {
  it('navigates from call site to .c definition, toggles to .h declaration, and opens <mcu.h> as Read-Only via context menu', async () => {
    const bridge = await createMultiFileBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('active-editor-file')).toHaveTextContent('src/main.c');
      expect(screen.getByTestId('codemirror-editor').textContent).toContain('hal_led_on');
    });

    // Click on the line containing hal_led_on() via Ctrl+click on the text span
    const editorHost = screen.getByTestId('codemirror-editor');
    const callLine = Array.from(editorHost.querySelectorAll('.cm-line')).find((el) =>
      el.textContent?.includes('hal_led_on();'),
    )!;
    expect(callLine).toBeDefined();
    const callSpan =
      Array.from(callLine.querySelectorAll('span')).find((el) =>
        el.textContent?.includes('hal_led_on'),
      ) ?? callLine;

    fireEvent.mouseDown(callSpan, {
      ctrlKey: true,
      button: 0,
      clientX: 10,
      clientY: 10,
      bubbles: true,
      cancelable: true,
    });

    await waitFor(() => {
      expect(screen.getByTestId('active-editor-file')).toHaveTextContent('src/hal_led.c');
      expect(screen.getByTestId('codemirror-editor')).toHaveAttribute('data-cursor-line', '3');
    });

    // Cursor is now on `void hal_led_on(void)` definition in src/hal_led.c;
    // Wait: jumpToLocation put cursor at column 6 ("hal_led_on"), so pressing F12 toggles to include/hal_led.h!
    const cmContent = screen.getByTestId('codemirror-editor').querySelector('.cm-content')!;
    fireEvent.keyDown(cmContent, { key: 'F12', code: 'F12', bubbles: true, cancelable: true });

    await waitFor(() => {
      expect(screen.getByTestId('active-editor-file')).toHaveTextContent('include/hal_led.h');
      expect(screen.getByTestId('codemirror-editor')).toHaveAttribute('data-cursor-line', '3');
    });

    // Switch back to src/main.c tab and right-click #include <mcu.h>
    fireEvent.click(screen.getByTestId('editor-tab-primary-0'));
    await waitFor(() => {
      expect(screen.getByTestId('active-editor-file')).toHaveTextContent('src/main.c');
    });

    const mcuLine = screen.getByTestId('codemirror-editor').querySelectorAll('.cm-line')[0];
    const mcuTarget = Array.from(mcuLine.querySelectorAll('span')).find((el) =>
      el.textContent?.includes('mcu.h'),
    ) ?? mcuLine;

    fireEvent.contextMenu(mcuTarget, { clientX: 25, clientY: 25, bubbles: true, cancelable: true });
    fireEvent.click(screen.getByTestId('editor-context-goto-definition'));

    await waitFor(() => {
      expect(screen.getByTestId('active-editor-file')).toHaveTextContent('system/include/mcu.h');
      expect(screen.getByTestId('codemirror-editor')).toHaveAttribute('data-readonly', 'true');
      const primaryPane = screen.getByTestId('editor-pane-primary');
      expect(within(primaryPane).getByText('Read-Only')).toBeInTheDocument();
    });
  }, 15000);
});
