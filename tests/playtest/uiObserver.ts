export interface RectSummary {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface LayoutAnomaly {
  kind: 'zero_size' | 'viewport_clip' | 'spotlight_mismatch' | 'spotlight_tooltip_overlap';
  selector: string;
  message: string;
  rect?: RectSummary;
}

export interface EditorTabObservation {
  paneId: string;
  title: string;
  active: boolean;
  readOnly: boolean;
  dirty: boolean;
}

export interface UiObservation {
  screen: 'home' | 'workbench' | 'unknown';
  home: {
    continueEnabled: boolean;
    saveName: string | null;
    continueMeta: string | null;
    continueCert: string | null;
  } | null;
  hud: {
    activeMode: string | null;
    badges: string[];
  };
  statusBar: {
    stage: string | null;
    mcu: string | null;
    diagnostics: string | null;
    memory: string | null;
  };
  modals: {
    stageGoalDialog: { visible: boolean; text: string } | null;
    spotlight: {
      visible: boolean;
      phase: 'welcome' | 'steps';
      text: string;
      cutoutRect: RectSummary | null;
      tooltipRect: RectSummary | null;
    } | null;
    verifyClearModal: { visible: boolean; text: string } | null;
    techTreeOverlay: { visible: boolean; text: string } | null;
    buildPipelineOverlay: { visible: boolean; text: string } | null;
    saveManagerModal: { visible: boolean; text: string } | null;
    homeNewSaveModal: { visible: boolean; text: string } | null;
  };
  leftSidebar: {
    activeView: 'explorer' | 'search' | 'briefing' | 'docs' | null;
    explorerFiles: string[];
    briefingText: string | null;
    docsText: string | null;
    searchText: string | null;
  };
  editor: {
    tabs: EditorTabObservation[];
    activeFile: string | null;
    code: string | null;
    docViewText: string | null;
    inlineDiagnostics: string[];
  };
  testbed: {
    visible: boolean;
    status: string | null;
    clock: string | null;
    leds: {
      statusLed: string | null;
      faultLed: string | null;
      contactorCoil: string | null;
      auxInput: string | null;
    };
    analogVoltagesText: string | null;
    evse: {
      cpState: string | null;
      cpDuty: string | null;
      ppState: string | null;
      faultsText: string | null;
    } | null;
    verifyFeedback: {
      visible: boolean;
      statusText: string | null;
      text: string | null;
    };
  };
  bottomPanel: {
    visible: boolean;
    activeTab: string | null;
    diagnostics: string[];
    rawLog: string | null;
    uartOutput: string | null;
    oscilloscopeVisible: boolean;
  };
  layoutAnomalies: LayoutAnomaly[];
}

interface CodeMirrorHostLike extends Element {
  __cmView?: {
    state?: {
      doc?: {
        toString(): string;
      };
    };
  };
}

/**
 * Extracts only player-visible UI state, text, full CodeMirror buffer, and layout
 * anomaly warnings from the DOM. Self-contained so it can run both in Vitest jsdom
 * and inside Playwright `page.evaluate(...)`.
 */
export function observeVisibleUi(
  doc: Document = document,
  win: Window = window,
): UiObservation {
  const cleanText = (el: Element | null): string | null => {
    if (!el) return null;
    const raw = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    return raw.length > 0 ? raw : null;
  };

  const isRendered = (el: Element | null): el is HTMLElement => {
    if (!el) return false;
    const style = win.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  };

  const toRect = (el: Element | null): RectSummary | null => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      top: Math.round(r.top),
      left: Math.round(r.left),
      width: Math.round(r.width),
      height: Math.round(r.height),
    };
  };

  const computeOverlapArea = (a: RectSummary, b: RectSummary): number => {
    const overlapW = Math.max(
      0,
      Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left),
    );
    const overlapH = Math.max(
      0,
      Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top),
    );
    return overlapW * overlapH;
  };

  const homeRoot = doc.querySelector('[data-testid="home-screen"]');
  const workbenchRoot = doc.querySelector('[data-testid="docked-workbench-shell"]');
  const screen: UiObservation['screen'] = isRendered(homeRoot)
    ? 'home'
    : isRendered(workbenchRoot)
      ? 'workbench'
      : 'unknown';

  const continueBtn = doc.querySelector('[data-testid="home-continue-btn"]') as HTMLButtonElement | null;
  const home =
    screen === 'home'
      ? {
          continueEnabled: Boolean(continueBtn && !continueBtn.disabled),
          saveName: cleanText(doc.querySelector('[data-testid="home-continue-save-name"]')),
          continueMeta: cleanText(doc.querySelector('[data-testid="home-continue-meta"]')),
          continueCert: cleanText(doc.querySelector('[data-testid="home-continue-cert"]')),
        }
      : null;

  const activeModeEl = doc.querySelector('.cc-hud-modes .is-active');
  const badges = Array.from(doc.querySelectorAll('.cc-hud-badge'))
    .filter(isRendered)
    .map((el) => cleanText(el))
    .filter((v): v is string => v !== null);

  const statusBar = {
    stage: cleanText(doc.querySelector('[data-testid="status-bar-stage"]')),
    mcu: cleanText(doc.querySelector('[data-testid="status-bar-mcu"]')),
    diagnostics: cleanText(doc.querySelector('[data-testid="status-bar-diag"]')),
    memory: cleanText(doc.querySelector('[data-testid="status-bar-memory"]')),
  };

  const readModal = (selector: string): { visible: boolean; text: string } | null => {
    const el = doc.querySelector(selector);
    if (!isRendered(el)) return null;
    return { visible: true, text: cleanText(el) ?? '' };
  };

  const spotlightEl = doc.querySelector('[data-testid="spotlight-overlay"]');
  const spotlightWelcome = doc.querySelector('[data-testid="spotlight-welcome-card"]');
  const spotlightCutout = doc.querySelector('[data-testid="spotlight-cutout"]');
  const spotlightTooltip = doc.querySelector('[data-testid="spotlight-tooltip"]');
  const spotlight = isRendered(spotlightEl)
    ? {
        visible: true,
        phase: (isRendered(spotlightWelcome) ? 'welcome' : 'steps') as 'welcome' | 'steps',
        text: cleanText(spotlightWelcome ?? spotlightTooltip ?? spotlightEl) ?? '',
        cutoutRect: isRendered(spotlightCutout) ? toRect(spotlightCutout) : null,
        tooltipRect: isRendered(spotlightTooltip) ? toRect(spotlightTooltip) : null,
      }
    : null;

  const modals = {
    stageGoalDialog: readModal('[data-testid="stage-goal-dialog"]'),
    spotlight,
    verifyClearModal: readModal('[data-testid="verify-clear-modal"]'),
    techTreeOverlay: readModal('[data-testid="tech-tree-overlay"]'),
    buildPipelineOverlay: readModal('[data-testid="build-pipeline-overlay"]'),
    saveManagerModal: readModal('[data-testid="save-manager-modal"]'),
    homeNewSaveModal: readModal('[data-testid="home-new-save-modal"]'),
  };

  const explorerEl = doc.querySelector('[data-testid="explorer-sidebar"]');
  const searchEl = doc.querySelector('[data-testid="search-sidebar"]');
  const briefingEl = doc.querySelector('[data-testid="mission-briefing-panel"]');
  const docsEl =
    doc.querySelector('[data-testid="floating-datasheet"]') ??
    doc.querySelector('.cc-ds-panel') ??
    doc.querySelector('.cc-ds-toc');

  const activeView: UiObservation['leftSidebar']['activeView'] = isRendered(briefingEl)
    ? 'briefing'
    : isRendered(explorerEl)
      ? 'explorer'
      : isRendered(searchEl)
        ? 'search'
        : isRendered(docsEl)
          ? 'docs'
          : null;

  const explorerFiles = isRendered(explorerEl)
    ? Array.from(explorerEl.querySelectorAll('[data-testid^="explorer-file-"], [data-testid^="explorer-folder-"]'))
        .map((el) => {
          const testId = el.getAttribute('data-testid') ?? '';
          if (testId.startsWith('explorer-file-')) {
            return testId.slice('explorer-file-'.length);
          }
          if (testId.startsWith('explorer-folder-') && !testId.startsWith('explorer-folder-diag-')) {
            return `${testId.slice('explorer-folder-'.length)}/`;
          }
          return null;
        })
        .filter((v): v is string => Boolean(v))
    : [];

  const tabs: EditorTabObservation[] = [];
  for (const tabEl of Array.from(doc.querySelectorAll('[data-testid^="editor-tab-"]'))) {
    const testId = tabEl.getAttribute('data-testid') ?? '';
    if (testId.startsWith('editor-tab-bar-')) continue;
    const match = /^editor-tab-(primary|secondary)-(\d+)$/.exec(testId);
    if (!match) continue;
    const [, paneId, index] = match;
    const active = tabEl.classList.contains('is-active');
    const readOnly = Boolean(doc.querySelector(`[data-testid="readonly-tab-${paneId}-${index}"]`));
    const dirty = Boolean(doc.querySelector(`[data-testid="dirty-tab-${paneId}-${index}"]`));
    const title = cleanText(tabEl) ?? '';
    tabs.push({ paneId, title, active, readOnly, dirty });
  }

  const activeTabEl = doc.querySelector('[data-testid="active-editor-file"]');
  const activeFile =
    cleanText(activeTabEl) ?? tabs.find((t) => t.active)?.title ?? null;

  const cmHost = doc.querySelector('[data-testid="codemirror-editor"]') as CodeMirrorHostLike | null;
  let code: string | null = null;
  if (cmHost) {
    const fromView = cmHost.__cmView?.state?.doc?.toString();
    if (typeof fromView === 'string') {
      code = fromView;
    } else {
      const cmContent = cmHost.querySelector('.cm-content');
      code = cmContent ? cmContent.textContent ?? '' : null;
    }
  }

  const docViewEl = doc.querySelector('[data-testid^="editor-doc-view-"]');
  const inlineDiagnostics = Array.from(
    doc.querySelectorAll('.cm-diagnostic-error, .cm-diagnostic-warning'),
  )
    .map((el) => cleanText(el))
    .filter((v): v is string => v !== null);

  const testbedEl = doc.querySelector('[data-testid="testbed-stage"]');
  const feedbackEl = doc.querySelector('[data-testid="testbed-verify-feedback-card"]');
  const analogPresetsEl = doc.querySelector('[data-testid="testbed-analog-presets"]');
  const evseControlsEl = doc.querySelector('[data-testid="testbed-evse-controls"]');
  const testbed = {
    visible: isRendered(testbedEl),
    status: cleanText(doc.querySelector('[data-testid="testbed-status"]')),
    clock: cleanText(doc.querySelector('[data-testid="testbed-clock"]')),
    leds: {
      statusLed: cleanText(doc.querySelector('[data-testid="testbed-led-status"]')),
      faultLed: cleanText(doc.querySelector('[data-testid="testbed-led-fault"]')),
      contactorCoil: cleanText(doc.querySelector('[data-testid="testbed-contactor-coil"]')),
      auxInput: cleanText(doc.querySelector('[data-testid="testbed-aux-indicator"]')),
    },
    analogVoltagesText: isRendered(analogPresetsEl) ? cleanText(analogPresetsEl) : null,
    evse: isRendered(evseControlsEl)
      ? {
          cpState: cleanText(doc.querySelector('[data-testid="testbed-cp-state-badge"]')),
          cpDuty: cleanText(doc.querySelector('[data-testid="testbed-cp-duty-badge"]')),
          ppState: cleanText(doc.querySelector('[data-testid="testbed-pp-state-badge"]')),
          faultsText: cleanText(evseControlsEl),
        }
      : null,
    verifyFeedback: {
      visible: isRendered(feedbackEl),
      statusText: cleanText(feedbackEl?.querySelector('.cc-verify-status') ?? null),
      text: cleanText(feedbackEl),
    },
  };

  const drawerEl = doc.querySelector('[data-testid="diagnostics-drawer"]');
  const activeBottomTabEl = drawerEl?.querySelector('.cc-diag-tab.is-active') ?? null;
  const diagnostics = Array.from(doc.querySelectorAll('[data-testid^="diagnostic-card-"]'))
    .filter(isRendered)
    .map((el) => cleanText(el))
    .filter((v): v is string => v !== null);

  const bottomPanel = {
    visible: isRendered(drawerEl),
    activeTab: cleanText(activeBottomTabEl),
    diagnostics,
    rawLog: cleanText(doc.querySelector('[data-testid="diagnostics-raw-log"]')),
    uartOutput: cleanText(doc.querySelector('[data-testid="uart-serial-output"]')),
    oscilloscopeVisible: isRendered(doc.querySelector('[data-testid="oscilloscope-panel"]')),
  };

  // Layout anomaly detection
  const layoutAnomalies: LayoutAnomaly[] = [];
  const vw = win.innerWidth || 0;
  const vh = win.innerHeight || 0;

  const zeroSizeSelectors = [
    '[data-testid="home-continue-btn"]',
    '[data-testid="verify-btn"]',
    '[data-testid="testbed-stage"]',
    '[data-testid="codemirror-editor"]',
    '[data-testid="workbench-status-bar"]',
    '[data-testid="stage-goal-dialog"]',
    '[data-testid="verify-clear-modal"]',
    '[data-testid="spotlight-cutout"]',
    '[data-testid="spotlight-tooltip"]',
  ];

  for (const selector of zeroSizeSelectors) {
    const el = doc.querySelector(selector);
    if (!isRendered(el)) continue;
    const rect = toRect(el);
    if (rect && (rect.width <= 0 || rect.height <= 0)) {
      layoutAnomalies.push({
        kind: 'zero_size',
        selector,
        message: `Element ${selector} rendered with ${rect.width}x${rect.height} size`,
        rect,
      });
    }
  }

  const clipSelectors = [
    '[data-testid="stage-goal-dialog"]',
    '[data-testid="verify-clear-modal"]',
    '[data-testid="save-manager-modal"]',
    '[data-testid="home-new-save-modal"]',
    '[data-testid="spotlight-tooltip"]',
    '[data-testid="spotlight-welcome-card"]',
  ];

  if (vw > 0 && vh > 0) {
    const tolerance = 2;
    for (const selector of clipSelectors) {
      const el = doc.querySelector(selector);
      if (!isRendered(el)) continue;
      const rect = toRect(el);
      if (!rect || rect.width <= 0 || rect.height <= 0) continue;
      if (
        rect.left < -tolerance ||
        rect.top < -tolerance ||
        rect.left + rect.width > vw + tolerance ||
        rect.top + rect.height > vh + tolerance
      ) {
        layoutAnomalies.push({
          kind: 'viewport_clip',
          selector,
          message: `Element ${selector} (${rect.left},${rect.top} ${rect.width}x${rect.height}) clips outside viewport ${vw}x${vh}`,
          rect,
        });
      }
    }
  }

  if (isRendered(spotlightCutout)) {
    const cutoutRect = toRect(spotlightCutout);
    const targetsAttr = spotlightCutout.getAttribute('data-spotlight-targets');
    if (cutoutRect && cutoutRect.width > 0 && cutoutRect.height > 0 && targetsAttr) {
      const targetSelectors = targetsAttr
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      let targetEl: Element | null = null;
      for (const sel of targetSelectors) {
        try {
          const candidate = doc.querySelector(sel);
          if (isRendered(candidate)) {
            targetEl = candidate;
            break;
          }
        } catch {
          // Ignore invalid selector fragments
        }
      }
      if (targetEl) {
        const targetRect = toRect(targetEl);
        if (targetRect && targetRect.width > 0 && targetRect.height > 0) {
          const overlapArea = computeOverlapArea(cutoutRect, targetRect);
          const centerDx = Math.abs(
            cutoutRect.left + cutoutRect.width / 2 - (targetRect.left + targetRect.width / 2),
          );
          const centerDy = Math.abs(
            cutoutRect.top + cutoutRect.height / 2 - (targetRect.top + targetRect.height / 2),
          );
          if (overlapArea === 0 || (centerDx > 48 && centerDy > 48)) {
            layoutAnomalies.push({
              kind: 'spotlight_mismatch',
              selector: '[data-testid="spotlight-cutout"]',
              message: `Spotlight cutout (${cutoutRect.left},${cutoutRect.top} ${cutoutRect.width}x${cutoutRect.height}) does not match target (${targetRect.left},${targetRect.top} ${targetRect.width}x${targetRect.height})`,
              rect: cutoutRect,
            });
          }
        }
      }
    }

    if (isRendered(spotlightTooltip) && cutoutRect && cutoutRect.width > 0 && cutoutRect.height > 0) {
      const tipRect = toRect(spotlightTooltip);
      if (tipRect && tipRect.width > 0 && tipRect.height > 0) {
        const overlapArea = computeOverlapArea(cutoutRect, tipRect);
        const tipArea = tipRect.width * tipRect.height;
        if (tipArea > 0 && overlapArea / tipArea > 0.15) {
          layoutAnomalies.push({
            kind: 'spotlight_tooltip_overlap',
            selector: '[data-testid="spotlight-tooltip"]',
            message: `Spotlight tooltip overlaps cutout by ${Math.round((overlapArea / tipArea) * 100)}%`,
            rect: tipRect,
          });
        }
      }
    }
  }

  return {
    screen,
    home,
    hud: {
      activeMode: cleanText(activeModeEl),
      badges,
    },
    statusBar,
    modals,
    leftSidebar: {
      activeView,
      explorerFiles,
      briefingText: isRendered(briefingEl) ? cleanText(briefingEl) : null,
      docsText: isRendered(docsEl) ? cleanText(docsEl) : null,
      searchText: isRendered(searchEl) ? cleanText(searchEl) : null,
    },
    editor: {
      tabs,
      activeFile,
      code,
      docViewText: isRendered(docViewEl) ? cleanText(docViewEl) : null,
      inlineDiagnostics,
    },
    testbed,
    bottomPanel,
    layoutAnomalies,
  };
}
