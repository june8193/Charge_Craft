import type { ViewportSize } from '../../core/persistence/DockedWorkbenchLayout';

/**
 * Returns the current renderer viewport dimensions with a 1440x900 fallback.
 */
export function getViewportSize(): ViewportSize {
  return {
    width: window.innerWidth || 1440,
    height: window.innerHeight || 900,
  };
}
