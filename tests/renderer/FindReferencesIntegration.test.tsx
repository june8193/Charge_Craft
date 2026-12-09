// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

static void local_helper(void) {
  hal_led_on();
}

int main(void) {
  local_helper();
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

describe('WorkbenchShell Find References & Peek Overlay integration', () => {
  it('opens Peek overlay via Shift+F12 / context menu, jumps to target file & line on Enter, and closes on Esc', async () => {
    const bridge = await createMultiFileBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('active-editor-file')).toHaveTextContent('src/main.c');
      expect(screen.getByTestId('codemirror-editor').textContent).toContain('hal_led_on');
    });

    // Right-click on `hal_led_on();` in src/main.c and choose "레퍼런스 찾기 (Shift+F12)"
    const editorHost = screen.getByTestId('codemirror-editor');
    const callLine = Array.from(editorHost.querySelectorAll('.cm-line')).find((el) =>
      el.textContent?.includes('hal_led_on();'),
    )!;
    const callSpan =
      Array.from(callLine.querySelectorAll('span')).find((el) =>
        el.textContent?.includes('hal_led_on'),
      ) ?? callLine;

    fireEvent.contextMenu(callSpan, { clientX: 25, clientY: 25, bubbles: true, cancelable: true });
    fireEvent.click(screen.getByTestId('editor-context-find-references'));

    await waitFor(() => {
      expect(screen.getByTestId('references-peek-overlay')).toBeInTheDocument();
      expect(screen.getByTestId('peek-symbol-name')).toHaveTextContent('hal_led_on');
      expect(screen.getByTestId('peek-total-count')).toHaveTextContent('4');
    });

    // First item is src/hal_led.c definition (line 3)
    expect(screen.getByTestId('peek-role-0')).toHaveTextContent('def');
    fireEvent.keyDown(window, { key: 'Enter', bubbles: true, cancelable: true });

    await waitFor(() => {
      expect(screen.queryByTestId('references-peek-overlay')).not.toBeInTheDocument();
      expect(screen.getByTestId('active-editor-file')).toHaveTextContent('src/hal_led.c');
      expect(screen.getByTestId('codemirror-editor')).toHaveAttribute('data-cursor-line', '3');
    });

    // Trigger Shift+F12 from src/hal_led.c definition and close with Escape
    const cmContent = screen.getByTestId('codemirror-editor').querySelector('.cm-content')!;
    fireEvent.keyDown(cmContent, {
      key: 'F12',
      code: 'F12',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });

    await waitFor(() => {
      expect(screen.getByTestId('references-peek-overlay')).toBeInTheDocument();
    });

    fireEvent.keyDown(window, { key: 'Escape', bubbles: true, cancelable: true });
    await waitFor(() => {
      expect(screen.queryByTestId('references-peek-overlay')).not.toBeInTheDocument();
    });
  }, 15000);

  it('falls back to Peek overlay when pressing F12 on a single definition with no separate declaration', async () => {
    const bridge = await createMultiFileBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('active-editor-file')).toHaveTextContent('src/main.c');
      expect(screen.getByTestId('codemirror-editor').textContent).toContain('local_helper');
    });

    // Ctrl+click on `local_helper();` -> jumps to definition on line 4 of src/main.c
    const editorHost = screen.getByTestId('codemirror-editor');
    const callLine = Array.from(editorHost.querySelectorAll('.cm-line')).find((el) =>
      el.textContent?.includes('local_helper();'),
    )!;
    const callSpan =
      Array.from(callLine.querySelectorAll('span')).find((el) =>
        el.textContent?.includes('local_helper'),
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
      expect(screen.getByTestId('codemirror-editor')).toHaveAttribute('data-cursor-line', '4');
    });

    // Cursor is now on `static void local_helper(void)` definition (no separate declaration) -> F12 opens Peek!
    const cmContent = screen.getByTestId('codemirror-editor').querySelector('.cm-content')!;
    fireEvent.keyDown(cmContent, { key: 'F12', code: 'F12', bubbles: true, cancelable: true });

    await waitFor(() => {
      expect(screen.getByTestId('references-peek-overlay')).toBeInTheDocument();
      expect(screen.getByTestId('peek-symbol-name')).toHaveTextContent('local_helper');
      expect(screen.getByTestId('peek-total-count')).toHaveTextContent('2');
    });
  }, 15000);
});
