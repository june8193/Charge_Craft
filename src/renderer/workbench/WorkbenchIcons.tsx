import type { ReactNode } from 'react';

export type WorkbenchIconName =
  | 'explorer'
  | 'search'
  | 'briefing'
  | 'docs'
  | 'lab'
  | 'pipeline'
  | 'tech-tree'
  | 'lock'
  | 'spotlight'
  | 'panel-left'
  | 'panel-bottom'
  | 'panel-right'
  | 'copy'
  | 'check'
  | 'bolt'
  | 'star'
  | 'close';

const ICON_PATHS: Record<WorkbenchIconName, ReactNode> = {
  explorer: (
    <path d="M2 3.75h4.1l1.25 1.35H14v7.4a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V3.75Z" />
  ),
  search: (
    <>
      <circle cx="7" cy="7" r="4.25" />
      <path d="m10.2 10.2 3.55 3.55" />
    </>
  ),
  briefing: (
    <>
      <rect x="3" y="3" width="10" height="11" rx="1.25" />
      <path d="M6 2v2h4V2M5.5 7.5h5M5.5 10.5h3.5" />
    </>
  ),
  docs: (
    <path d="M2 3.5h4.5A1.5 1.5 0 0 1 8 5v8a1.25 1.25 0 0 0-1.25-1.25H2V3.5Zm12 0H9.5A1.5 1.5 0 0 0 8 5v8a1.25 1.25 0 0 1 1.25-1.25H14V3.5Z" />
  ),
  lab: (
    <path d="M5.25 4.75 2 8l3.25 3.25M10.75 4.75 14 8l-3.25 3.25M9 3.5l-2 9" />
  ),
  pipeline: (
    <path d="M8 2.5 14 5.5 8 8.5 2 5.5 8 2.5ZM2 8l6 3 6-3M2 10.5l6 3 6-3" />
  ),
  'tech-tree': (
    <>
      <circle cx="4" cy="4" r="1.5" />
      <circle cx="4" cy="12" r="1.5" />
      <circle cx="12" cy="8" r="1.5" />
      <path d="M5.5 4h2.25a1.5 1.5 0 0 1 1.5 1.5V8h1.25M5.5 12h2.25a1.5 1.5 0 0 0 1.5-1.5V8" />
    </>
  ),
  lock: (
    <>
      <rect x="3.5" y="7" width="9" height="6.5" rx="1.25" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
    </>
  ),
  spotlight: (
    <path d="M6 11.5h4M6.5 13.5h3M5.5 9.5A4 4 0 1 1 10.5 9.5c-.4.35-.5.7-.5 1H6c0-.3-.1-.65-.5-1Z" />
  ),
  'panel-left': (
    <>
      <rect x="2" y="2.5" width="12" height="11" rx="1.5" />
      <path d="M6 2.5v11" />
    </>
  ),
  'panel-bottom': (
    <>
      <rect x="2" y="2.5" width="12" height="11" rx="1.5" />
      <path d="M2 9.5h12" />
    </>
  ),
  'panel-right': (
    <>
      <rect x="2" y="2.5" width="12" height="11" rx="1.5" />
      <path d="M10 2.5v11" />
    </>
  ),
  copy: (
    <>
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.25" />
      <path d="M10.5 5.5V3.75A1.25 1.25 0 0 0 9.25 2.5H3.75A1.25 1.25 0 0 0 2.5 3.75v5.5a1.25 1.25 0 0 0 1.25 1.25H5.5" />
    </>
  ),
  check: <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />,
  bolt: <path d="M9 2 3.5 9h4.2L7 14l5.5-7H8.3L9 2Z" />,
  star: (
    <path d="M8 2.25 9.75 5.8l3.9.57-2.82 2.75.67 3.88L8 11.17 4.5 13l.67-3.88L2.35 6.37l3.9-.57L8 2.25Z" />
  ),
  close: <path d="M4 4l8 8M12 4l-8 8" />,
};

interface WorkbenchIconProps {
  name: WorkbenchIconName;
  size?: number;
  className?: string;
}

/**
 * Renders a 1.5px-stroke monochrome SVG icon aligned to currentColor.
 */
export function WorkbenchIcon({ name, size = 14, className }: WorkbenchIconProps) {
  return (
    <svg
      className={className ? `cc-icon ${className}` : 'cc-icon'}
      data-icon={name}
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICON_PATHS[name]}
    </svg>
  );
}

export type EditorTabIconTarget =
  | { kind: 'file'; path: string }
  | { kind: 'doc' }
  | { kind: 'scope' };

export type FileIconVariant =
  | 'c-source'
  | 'header'
  | 'makefile'
  | 'markdown'
  | 'generic';

export type EditorTabIconVariant = FileIconVariant | 'doc' | 'scope';

export function resolveFileIconVariant(filePathOrName: string): FileIconVariant {
  const baseName = (filePathOrName.split('/').pop() ?? filePathOrName).toLowerCase();
  if (baseName === 'makefile') {
    return 'makefile';
  }
  if (baseName.endsWith('.md')) {
    return 'markdown';
  }
  if (baseName.endsWith('.h')) {
    return 'header';
  }
  if (baseName.endsWith('.c')) {
    return 'c-source';
  }
  return 'generic';
}

const FILE_PAGE_OUTLINE_PATHS = (
  <>
    <path d="M3 2h6.5L13 5.5V14H3V2Z" />
    <path d="M9.5 2v3.5H13" />
  </>
);

const TAB_ICON_PATHS: Record<EditorTabIconVariant, ReactNode> = {
  'c-source': (
    <>
      {FILE_PAGE_OUTLINE_PATHS}
      <path d="M9.75 7.75a2.1 2.1 0 1 0 0 3.1" />
    </>
  ),
  header: (
    <>
      {FILE_PAGE_OUTLINE_PATHS}
      <path d="M6.25 7.25v4.25M9.75 7.25v4.25M6.25 9.35h3.5" />
    </>
  ),
  makefile: (
    <>
      {FILE_PAGE_OUTLINE_PATHS}
      <path d="M5.75 11.5V7.25L8 9.75l2.25-2.5v4.25" />
    </>
  ),
  markdown: (
    <>
      {FILE_PAGE_OUTLINE_PATHS}
      <path d="M5.15 11.5V8l1.45 1.7L8.05 8v3.5M10.35 7.75v3.75m-1.05-1.1 1.05 1.1 1.05-1.1" />
    </>
  ),
  generic: (
    <>
      {FILE_PAGE_OUTLINE_PATHS}
      <path d="M5.5 8.5h5M5.5 11h3.5" />
    </>
  ),
  doc: ICON_PATHS.docs,
  scope: <path d="M1.5 8h2.5l1.5-4.25 2.5 8.5 2-5.75 1.5 1.5H14.5" />,
};

interface EditorTabIconProps {
  target: EditorTabIconTarget;
  size?: number;
  className?: string;
}

/**
 * Renders a pure-vector SVG icon for editor tabs and auxiliary window headers
 * without <text> nodes so label textContent remains unpolluted.
 */
export function EditorTabIcon({ target, size = 14, className }: EditorTabIconProps) {
  const variant: EditorTabIconVariant =
    target.kind === 'file' ? resolveFileIconVariant(target.path) : target.kind;
  const classes = className
    ? `cc-icon cc-tab-icon cc-tab-icon-${variant} ${className}`
    : `cc-icon cc-tab-icon cc-tab-icon-${variant}`;

  return (
    <svg
      className={classes}
      data-tab-icon-variant={variant}
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {TAB_ICON_PATHS[variant]}
    </svg>
  );
}
