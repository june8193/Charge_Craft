// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { FindReferencesResult } from '../../src/core/editor/FindReferences';
import { ReferencesPeekOverlay } from '../../src/renderer/workbench/ReferencesPeekOverlay';

afterEach(() => {
  cleanup();
});

function createSampleResult(): FindReferencesResult {
  const refs = [
    {
      file: 'src/hal_led.c',
      line: 3,
      column: 6,
      from: 28,
      to: 38,
      role: 'definition' as const,
      lineText: 'void hal_led_on(void) {',
      matchStart: 5,
      matchEnd: 15,
    },
    {
      file: 'include/hal_led.h',
      line: 6,
      column: 6,
      from: 55,
      to: 65,
      role: 'declaration' as const,
      lineText: 'void hal_led_on(void);',
      matchStart: 5,
      matchEnd: 15,
    },
    {
      file: 'src/main.c',
      line: 9,
      column: 3,
      from: 90,
      to: 100,
      role: 'reference' as const,
      lineText: 'hal_led_on();',
      matchStart: 0,
      matchEnd: 10,
    },
  ];
  return {
    symbolName: 'hal_led_on',
    totalCount: 3,
    groups: [
      { file: 'src/hal_led.c', items: [refs[0]] },
      { file: 'include/hal_led.h', items: [refs[1]] },
      { file: 'src/main.c', items: [refs[2]] },
    ],
    references: refs,
  };
}

describe('ReferencesPeekOverlay', () => {
  it('renders symbol name, total count, file groups, role badges (def/decl/ref), line numbers, and highlighted match', () => {
    const result = createSampleResult();
    render(
      <ReferencesPeekOverlay
        result={result}
        onSelectReference={() => {}}
        onClose={() => {}}
      />,
    );

    expect(screen.getByTestId('references-peek-overlay')).toBeInTheDocument();
    expect(screen.getByTestId('peek-symbol-name')).toHaveTextContent('hal_led_on');
    expect(screen.getByTestId('peek-total-count')).toHaveTextContent('3');

    expect(screen.getByTestId('peek-role-0')).toHaveTextContent('def');
    expect(screen.getByTestId('peek-role-1')).toHaveTextContent('decl');
    expect(screen.getByTestId('peek-role-2')).toHaveTextContent('ref');

    expect(screen.getByText('src/hal_led.c')).toBeInTheDocument();
    expect(screen.getByText('include/hal_led.h')).toBeInTheDocument();
    expect(screen.getByText('src/main.c')).toBeInTheDocument();

    const marks = screen
      .getByTestId('references-peek-overlay')
      .querySelectorAll('mark.cc-peek-match');
    expect(marks).toHaveLength(3);
    expect(marks[0]).toHaveTextContent('hal_led_on');
  });

  it('navigates items with ArrowDown/ArrowUp and selects with Enter or click, and closes on Escape or close button', () => {
    const result = createSampleResult();
    const onSelectReference = vi.fn();
    const onClose = vi.fn();

    render(
      <ReferencesPeekOverlay
        result={result}
        onSelectReference={onSelectReference}
        onClose={onClose}
      />,
    );

    expect(screen.getByTestId('peek-item-0')).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(window, { key: 'ArrowDown', bubbles: true, cancelable: true });
    expect(screen.getByTestId('peek-item-1')).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(window, { key: 'ArrowDown', bubbles: true, cancelable: true });
    expect(screen.getByTestId('peek-item-2')).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(window, { key: 'ArrowUp', bubbles: true, cancelable: true });
    expect(screen.getByTestId('peek-item-1')).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(window, { key: 'Enter', bubbles: true, cancelable: true });
    expect(onSelectReference).toHaveBeenCalledTimes(1);
    expect(onSelectReference).toHaveBeenCalledWith(result.references[1]);

    fireEvent.click(screen.getByTestId('peek-item-2'));
    expect(onSelectReference).toHaveBeenCalledTimes(2);
    expect(onSelectReference).toHaveBeenLastCalledWith(result.references[2]);

    fireEvent.keyDown(window, { key: 'Escape', bubbles: true, cancelable: true });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('peek-close-btn'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
