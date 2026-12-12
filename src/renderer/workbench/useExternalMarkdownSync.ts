import { useCallback, useEffect, useRef } from 'react';

/**
 * Coordinates external value/filePath updates with locally emitted markdown edits
 * so controlled round-trips and mode switches never trigger infinite update loops.
 */
export function useExternalMarkdownSync(
  value: string,
  filePath: string | undefined,
  onExternalSync: (nextValue: string) => void,
): {
  recordLocalChange: (nextValue: string) => boolean;
} {
  const onExternalSyncRef = useRef(onExternalSync);
  onExternalSyncRef.current = onExternalSync;

  const lastFilePathRef = useRef(filePath);
  const lastPropValueRef = useRef(value);
  const lastEmittedRef = useRef(value);

  useEffect(() => {
    const fileChanged = filePath !== lastFilePathRef.current;
    if (fileChanged) {
      lastFilePathRef.current = filePath;
      lastPropValueRef.current = value;
      lastEmittedRef.current = value;
      onExternalSyncRef.current(value);
      return;
    }
    if (value === lastPropValueRef.current) {
      return;
    }
    lastPropValueRef.current = value;
    if (value !== lastEmittedRef.current) {
      lastEmittedRef.current = value;
      onExternalSyncRef.current(value);
    }
  }, [filePath, value]);

  const recordLocalChange = useCallback((nextValue: string): boolean => {
    if (nextValue === lastEmittedRef.current) {
      return false;
    }
    lastEmittedRef.current = nextValue;
    return true;
  }, []);

  return { recordLocalChange };
}
