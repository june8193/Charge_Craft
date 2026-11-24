import type { ResizeDirection } from '../../core/persistence/WorkspacePersistence';
import type { useWindowResize } from './useWindowResize';

const RESIZE_DIRECTIONS: readonly ResizeDirection[] = [
  'n',
  's',
  'e',
  'w',
  'ne',
  'nw',
  'se',
  'sw',
];

interface ResizeHandlesProps {
  getResizeHandleProps: ReturnType<typeof useWindowResize>['getResizeHandleProps'];
}

export function ResizeHandles({ getResizeHandleProps }: ResizeHandlesProps) {
  return (
    <>
      {RESIZE_DIRECTIONS.map((dir) => (
        <div
          key={dir}
          className={`cc-resize-handle is-${dir}`}
          data-resize-dir={dir}
          aria-hidden="true"
          {...getResizeHandleProps(dir)}
        />
      ))}
    </>
  );
}
