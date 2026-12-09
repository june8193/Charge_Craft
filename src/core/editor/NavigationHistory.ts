export const DEFAULT_MAX_NAVIGATION_ENTRIES = 100;

export interface NavigationLocation {
  readonly file: string;
  readonly line: number;
  readonly column: number;
}

export interface NavigationHistoryState {
  readonly entries: readonly NavigationLocation[];
  readonly cursor: number;
  readonly maxEntries: number;
}

export interface NavigationStepResult {
  readonly state: NavigationHistoryState;
  readonly location: NavigationLocation | null;
}

/** Creates an empty immutable navigation history stack. */
export function createNavigationHistory(
  maxEntries: number = DEFAULT_MAX_NAVIGATION_ENTRIES,
): NavigationHistoryState {
  return {
    entries: [],
    cursor: -1,
    maxEntries: Math.max(1, maxEntries),
  };
}

function normalizeLocation(location: NavigationLocation): NavigationLocation {
  return {
    file: location.file,
    line: Math.max(1, location.line),
    column: Math.max(1, location.column),
  };
}

/**
 * Pushes a location onto the history stack, clearing any forward branch,
 * deduplicating consecutive `(file, line)` entries, and enforcing `maxEntries`.
 */
export function pushNavigationLocation(
  state: NavigationHistoryState,
  location: NavigationLocation,
): NavigationHistoryState {
  const normalized = normalizeLocation(location);
  const activeBranch =
    state.cursor >= 0 ? state.entries.slice(0, state.cursor + 1) : [];

  const last = activeBranch[activeBranch.length - 1];
  let nextEntries: NavigationLocation[];
  if (last && last.file === normalized.file && last.line === normalized.line) {
    nextEntries = [...activeBranch.slice(0, -1), normalized];
  } else {
    nextEntries = [...activeBranch, normalized];
  }

  if (nextEntries.length > state.maxEntries) {
    nextEntries = nextEntries.slice(nextEntries.length - state.maxEntries);
  }

  return {
    ...state,
    entries: nextEntries,
    cursor: nextEntries.length - 1,
  };
}

/** Records a jump from an optional origin location to a target location. */
export function recordNavigationJump(
  state: NavigationHistoryState,
  from: NavigationLocation | null,
  to: NavigationLocation,
): NavigationHistoryState {
  const withOrigin = from ? pushNavigationLocation(state, from) : state;
  return pushNavigationLocation(withOrigin, to);
}

/** Returns true when stepping backward in history is possible. */
export function canGoBack(state: NavigationHistoryState): boolean {
  return state.cursor > 0;
}

/** Returns true when stepping forward in history is possible. */
export function canGoForward(state: NavigationHistoryState): boolean {
  return state.cursor >= 0 && state.cursor < state.entries.length - 1;
}

/** Moves one step backward in history and returns the target location. */
export function goBack(state: NavigationHistoryState): NavigationStepResult {
  if (!canGoBack(state)) {
    return { state, location: null };
  }
  const nextCursor = state.cursor - 1;
  return {
    state: { ...state, cursor: nextCursor },
    location: state.entries[nextCursor] ?? null,
  };
}

/** Moves one step forward in history and returns the target location. */
export function goForward(state: NavigationHistoryState): NavigationStepResult {
  if (!canGoForward(state)) {
    return { state, location: null };
  }
  const nextCursor = state.cursor + 1;
  return {
    state: { ...state, cursor: nextCursor },
    location: state.entries[nextCursor] ?? null,
  };
}
