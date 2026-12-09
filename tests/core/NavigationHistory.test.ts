import { describe, expect, it } from 'vitest';
import {
  canGoBack,
  canGoForward,
  createNavigationHistory,
  goBack,
  goForward,
  pushNavigationLocation,
  recordNavigationJump,
} from '../../src/core/editor/NavigationHistory';

describe('NavigationHistory', () => {
  it('starts empty and cannot go back or forward', () => {
    const history = createNavigationHistory();
    expect(canGoBack(history)).toBe(false);
    expect(canGoForward(history)).toBe(false);
    expect(goBack(history).location).toBeNull();
    expect(goForward(history).location).toBeNull();
  });

  it('records a jump and allows navigating back and forward', () => {
    let history = createNavigationHistory();
    history = recordNavigationJump(
      history,
      { file: 'src/main.c', line: 10, column: 5 },
      { file: 'src/gpio.c', line: 24, column: 1 },
    );

    expect(canGoBack(history)).toBe(true);
    expect(canGoForward(history)).toBe(false);

    const back = goBack(history);
    expect(back.location).toEqual({ file: 'src/main.c', line: 10, column: 5 });
    expect(canGoBack(back.state)).toBe(false);
    expect(canGoForward(back.state)).toBe(true);

    const forward = goForward(back.state);
    expect(forward.location).toEqual({ file: 'src/gpio.c', line: 24, column: 1 });
    expect(canGoBack(forward.state)).toBe(true);
    expect(canGoForward(forward.state)).toBe(false);
  });

  it('deduplicates consecutive entries with the same (file, line)', () => {
    let history = createNavigationHistory();
    history = pushNavigationLocation(history, { file: 'src/main.c', line: 12, column: 3 });
    history = pushNavigationLocation(history, { file: 'src/main.c', line: 12, column: 15 });
    history = pushNavigationLocation(history, { file: 'src/main.c', line: 12, column: 1 });

    expect(history.entries).toHaveLength(1);
    expect(history.entries[0]).toEqual({ file: 'src/main.c', line: 12, column: 1 });
    expect(canGoBack(history)).toBe(false);
  });

  it('retains non-consecutive entries with the same (file, line)', () => {
    let history = createNavigationHistory();
    history = pushNavigationLocation(history, { file: 'src/main.c', line: 12, column: 1 });
    history = pushNavigationLocation(history, { file: 'src/gpio.c', line: 8, column: 1 });
    history = pushNavigationLocation(history, { file: 'src/main.c', line: 12, column: 1 });

    expect(history.entries).toHaveLength(3);
  });

  it('clears the forward branch when a new jump occurs after going back', () => {
    let history = createNavigationHistory();
    history = recordNavigationJump(
      history,
      { file: 'src/main.c', line: 5, column: 1 },
      { file: 'src/gpio.c', line: 10, column: 1 },
    );
    history = recordNavigationJump(
      history,
      { file: 'src/gpio.c', line: 15, column: 1 },
      { file: 'src/uart.c', line: 20, column: 1 },
    );

    const back1 = goBack(history);
    const back2 = goBack(back1.state);
    expect(back2.location).toEqual({ file: 'src/gpio.c', line: 10, column: 1 });
    expect(canGoForward(back2.state)).toBe(true);

    const branched = recordNavigationJump(
      back2.state,
      { file: 'src/gpio.c', line: 10, column: 4 },
      { file: 'src/adc.c', line: 30, column: 2 },
    );

    expect(canGoForward(branched)).toBe(false);
    expect(branched.entries).toEqual([
      { file: 'src/main.c', line: 5, column: 1 },
      { file: 'src/gpio.c', line: 10, column: 4 },
      { file: 'src/adc.c', line: 30, column: 2 },
    ]);
  });

  it('caps history at 100 entries by dropping oldest entries', () => {
    let history = createNavigationHistory();
    for (let i = 1; i <= 120; i++) {
      history = pushNavigationLocation(history, { file: 'src/main.c', line: i, column: 1 });
    }

    expect(history.entries).toHaveLength(100);
    expect(history.entries[0]).toEqual({ file: 'src/main.c', line: 21, column: 1 });
    expect(history.entries[99]).toEqual({ file: 'src/main.c', line: 120, column: 1 });
    expect(history.cursor).toBe(99);
  });

  it('records target only when origin is null', () => {
    let history = createNavigationHistory();
    history = recordNavigationJump(history, null, { file: 'src/main.c', line: 8, column: 2 });
    expect(history.entries).toEqual([{ file: 'src/main.c', line: 8, column: 2 }]);
    expect(canGoBack(history)).toBe(false);
  });
});
