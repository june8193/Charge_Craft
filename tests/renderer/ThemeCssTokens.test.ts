import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT_DIR = path.resolve(__dirname, '../..');
const INDEX_HTML_PATH = path.join(ROOT_DIR, 'index.html');
const STYLES_CSS_PATH = path.join(ROOT_DIR, 'src/renderer/styles.css');
const RENDERER_DIR = path.join(ROOT_DIR, 'src/renderer');

function readText(filePath: string): string {
  return fs.readFileSync(filePath, 'utf8');
}

function collectRendererSourceFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectRendererSourceFiles(fullPath));
    } else if (entry.isFile() && /\.(ts|tsx|css)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

describe('Theme CSS tokens and dark color-scheme integrity', () => {
  it('declares color-scheme: dark in index.html and :root', () => {
    const html = readText(INDEX_HTML_PATH);
    const css = readText(STYLES_CSS_PATH);

    expect(html).toMatch(/<meta\s+name=["']color-scheme["']\s+content=["']dark["']\s*\/?>/i);
    expect(css).toMatch(/:root\s*\{[^}]*color-scheme:\s*dark\s*;/s);
  });

  it('defines all required --cc-* tokens in :root and has zero undefined --cc-* references', () => {
    const css = readText(STYLES_CSS_PATH);
    const rootMatch = css.match(/:root\s*\{([^}]*)\}/s);
    expect(rootMatch).not.toBeNull();
    const rootBlock = rootMatch![1];

    const requiredTokens = [
      '--cc-chrome',
      '--cc-text-muted',
      '--cc-text-primary',
      '--cc-hover',
      '--cc-border-strong',
      '--cc-radius-md',
    ];
    for (const token of requiredTokens) {
      expect(rootBlock).toMatch(new RegExp(`${token}\\s*:`));
    }

    const definedTokens = new Set(
      Array.from(css.matchAll(/(--cc-[a-z0-9-]+)\s*:/g), (m) => m[1]),
    );

    const undefinedRefs: string[] = [];
    for (const filePath of collectRendererSourceFiles(RENDERER_DIR)) {
      const content = readText(filePath);
      for (const match of content.matchAll(/var\(\s*(--cc-[a-z0-9-]+)/g)) {
        const token = match[1];
        if (!definedTokens.has(token)) {
          undefinedRefs.push(`${path.relative(ROOT_DIR, filePath)}:${token}`);
        }
      }
    }

    expect(undefinedRefs).toEqual([]);
  });

  it('unifies hardcoded navy (#0f172a/#1e293b) and neon sky (#38bdf8) colors in UI chrome to Zinc/Steel-Blue tokens', () => {
    const css = readText(STYLES_CSS_PATH);
    // Preserve PCB solder-mask/board SVG internals and Oscilloscope waveform canvas
    const withoutPreservedBlocks = css
      .replace(/\.cc-pcb-(?:mcu|aux|slot)[^{]*\{[^}]*\}/gs, '')
      .replace(/\.cc-scope-canvas\s*\{[^}]*\}/gs, '');

    const forbiddenPatterns = [
      /#0f172a\b/gi,
      /#1e293b\b/gi,
      /#38bdf8\b/gi,
      /rgba\(\s*15\s*,\s*23\s*,\s*42\b/gi,
      /rgba\(\s*30\s*,\s*41\s*,\s*59\b/gi,
      /rgba\(\s*2\s*,\s*6\s*,\s*23\b/gi,
      /rgba\(\s*56\s*,\s*189\s*,\s*248\b/gi,
    ];

    const matches: string[] = [];
    for (const pattern of forbiddenPatterns) {
      for (const m of withoutPreservedBlocks.matchAll(pattern)) {
        matches.push(m[0]);
      }
    }
    expect(matches).toEqual([]);
  });

  it('defines E1 slim capsule dark scrollbar rules across scrollable areas', () => {
    const css = readText(STYLES_CSS_PATH);

    expect(css).toMatch(/::-webkit-scrollbar\s*\{[^}]*width:\s*8px\s*;[^}]*height:\s*8px\s*;/s);
    expect(css).toMatch(/::-webkit-scrollbar-track\s*,?\s*[^{]*\{[^}]*background:\s*transparent\s*;/s);
    expect(css).toMatch(/::-webkit-scrollbar-corner\s*\{[^}]*background:\s*transparent\s*;/s);
    expect(css).toMatch(
      /::-webkit-scrollbar-thumb\s*\{[^}]*border-radius:\s*999px\s*;[^}]*background-clip:\s*content-box\s*;/s,
    );
    expect(css).toMatch(/:hover::-webkit-scrollbar-thumb/);
    expect(css).toMatch(/::-webkit-scrollbar-thumb:hover/);
    expect(css).toMatch(/::-webkit-scrollbar-thumb:active/);
  });

  it('unifies monospace font-family to --cc-font-mono, applies tabular-nums to numeric readouts, and adds 120ms button/tab micro-interactions', () => {
    const css = readText(STYLES_CSS_PATH);
    const withoutRoot = css.replace(/:root\s*\{[^}]*\}/s, '');

    // No hardcoded ui-monospace or Consolas fallback outside :root
    expect(withoutRoot).not.toMatch(/font-family:\s*ui-monospace/i);
    expect(withoutRoot).not.toMatch(/font-family:\s*Consolas/i);

    // tabular-nums on clock/cycle, voltage mV (.cc-mono), MMIO hex/watch, and status bar
    expect(css).toMatch(/\.cc-testbed-clock\s*\{[^}]*font-variant-numeric:\s*tabular-nums\s*;/s);
    expect(css).toMatch(/\.cc-mono\s*\{[^}]*font-variant-numeric:\s*tabular-nums\s*;/s);
    expect(css).toMatch(/\.cc-mmio-hex\s*\{[^}]*font-variant-numeric:\s*tabular-nums\s*;/s);
    expect(css).toMatch(/\.cc-status-bar\s*\{[^}]*font-variant-numeric:\s*tabular-nums\s*;/s);

    // 120ms transitions & active press feedback on major buttons/tabs
    for (const selector of [
      '\\.cc-hud-btn',
      '\\.cc-sandbox-btn',
      '\\.cc-preset-btn',
      '\\.cc-editor-tab-btn',
    ]) {
      expect(css).toMatch(new RegExp(`${selector}\\s*\\{[^}]*transition:[^}]*120ms`, 's'));
      expect(css).toMatch(
        new RegExp(`${selector}:active(?::not\\(:disabled\\))?\\s*\\{[^}]*translateY\\(1px\\)`, 's'),
      );
    }
  });

  it('uses B1 2x2 grid for Testbed LED/AUX tiles and 1-column full-width layout for CP/PP & EVSE panels', () => {
    const css = readText(STYLES_CSS_PATH);

    expect(css).toMatch(
      /\.cc-testbed-leds\s*\{[^}]*display:\s*grid\s*;[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)\s*;/s,
    );
    expect(css).toMatch(
      /\.cc-analog-presets\s*\{[^}]*display:\s*grid\s*;[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s*;/s,
    );
  });

  it('applies C1 border diet to MissionBriefingPanel while keeping goal left-accent callout', () => {
    const css = readText(STYLES_CSS_PATH);

    expect(css).toMatch(/\.cc-briefing-goal-box\s*\{[^}]*border-left:\s*3px\s+solid\s+var\(--cc-accent-border\)/s);
    const constraintsRule = css.match(/\.cc-briefing-constraints\s*\{([^}]*)\}/s)?.[1] ?? '';
    expect(constraintsRule).not.toMatch(/\bborder\s*:/);

    const checklistItemRule = css.match(/\.cc-briefing-checklist-item\s*\{([^}]*)\}/s)?.[1] ?? '';
    expect(checklistItemRule).not.toMatch(/\bborder\s*:/);

    expect(css).not.toMatch(/\.cc-hint-empty\b/);
  });

  it('uses D2 left-aligned HomeScreen layout with equal-column secondary actions', () => {
    const css = readText(STYLES_CSS_PATH);

    expect(css).toMatch(/\.cc-home-screen\s*\{[^}]*justify-content:\s*flex-start\s*;/s);
    expect(css).toMatch(/\.cc-home-hero\s*\{[^}]*align-items:\s*flex-start\s*;[^}]*text-align:\s*left\s*;/s);
    expect(css).toMatch(
      /\.cc-home-secondary-actions\s*\{[^}]*display:\s*grid\s*;[^}]*grid-auto-flow:\s*column\s*;[^}]*grid-auto-columns:\s*minmax\(0,\s*1fr\)\s*;/s,
    );
  });

  it('applies Pretendard UI typography, 210px 1-line ellipsis, Style A seamless chrome, unified hover, and file/doc icon colors to editor tabs', () => {
    const css = readText(STYLES_CSS_PATH);

    // Tab bar height 36px and inset bottom border to avoid overflow-x clipping
    expect(css).toMatch(
      /\.cc-tab-bar\s*\{[^}]*height:\s*36px\s*;[^}]*box-shadow:\s*inset\s+0\s+-1px\s+0\s+var\(--cc-border-subtle\)\s*;/s,
    );
    expect(css).toMatch(/\.cc-tab-list\s*\{[^}]*gap:\s*0\s*;[^}]*overflow-x:\s*auto\s*;/s);

    // Seamless active tab merges into --cc-code-bg without box-shadow bottom line
    expect(css).toMatch(/\.cc-editor-tab\s*\{[^}]*height:\s*100%\s*;/s);
    const editorTabRule = css.match(/\.cc-editor-tab\s*\{([^}]*)\}/s)?.[1] ?? '';
    expect(editorTabRule).not.toMatch(/border-right\s*:\s*1px/);
    expect(css).toMatch(
      /\.cc-editor-tab\.is-active\s*\{[^}]*background:\s*var\(--cc-code-bg\)\s*;[^}]*border-top-color:\s*var\(--cc-accent-border\)\s*;[^}]*box-shadow:\s*none\s*;/s,
    );

    // Pretendard Variable (--cc-font-ui) typography & active weight
    const tabBtnRule = css.match(/\.cc-editor-tab-btn\s*\{([^}]*)\}/s)?.[1] ?? '';
    expect(tabBtnRule).toMatch(/font-family:\s*var\(--cc-font-ui\)\s*;/);
    expect(tabBtnRule).toMatch(/font-size:\s*12\.5px\s*;/);
    expect(tabBtnRule).toMatch(/letter-spacing:\s*-0\.01em\s*;/);
    expect(tabBtnRule).toMatch(/font-weight:\s*400\s*;/);
    expect(css).toMatch(
      /\.cc-editor-tab\.is-active\s+\.cc-editor-tab-btn\s*\{[^}]*color:\s*var\(--cc-text-strong\)\s*;[^}]*font-weight:\s*500\s*;/s,
    );

    // 1-line nowrap + 210px ellipsis truncation
    const tabLabelRule = css.match(/\.cc-editor-tab-label\s*\{([^}]*)\}/s)?.[1] ?? '';
    expect(tabLabelRule).toMatch(/white-space:\s*nowrap\s*;/);
    expect(tabLabelRule).toMatch(/max-width:\s*210px\s*;/);
    expect(tabLabelRule).toMatch(/overflow:\s*hidden\s*;/);
    expect(tabLabelRule).toMatch(/text-overflow:\s*ellipsis\s*;/);

    // Unified tab hover and close button visibility (hidden on inactive, shown on active/hover/focus)
    expect(css).toMatch(/\.cc-editor-tab:hover\s*\{[^}]*background:\s*var\(--cc-hover\)\s*;/s);
    expect(css).toMatch(/\.cc-editor-tab-close\s*\{[^}]*opacity:\s*0\s*;/s);
    expect(css).toMatch(
      /\.cc-editor-tab\.is-active\s+\.cc-editor-tab-close[^}]*\.cc-editor-tab:hover\s+\.cc-editor-tab-close[^}]*\.cc-editor-tab:focus-within\s+\.cc-editor-tab-close[^}]*\{[^}]*opacity:\s*1\s*;/s,
    );

    // Icon variant colors matching Explorer
    expect(css).toMatch(/\.cc-tab-icon-c-source\s*\{[^}]*color:\s*var\(--cc-accent-text\)\s*;/s);
    expect(css).toMatch(/\.cc-tab-icon-header\s*\{[^}]*color:\s*#c084fc\s*;/s);
    expect(css).toMatch(/\.cc-tab-icon-makefile\s*\{[^}]*color:\s*#fb923c\s*;/s);
    expect(css).toMatch(/\.cc-tab-icon-generic\s*\{[^}]*color:\s*var\(--cc-muted\)\s*;/s);

    // 2-pane split focus differentiation: unfocused pane dims active tab top accent and label
    expect(css).toMatch(
      /\.cc-editor-pane:not\(\.is-active-pane\)\s+\.cc-editor-tab\.is-active\s*\{[^}]*border-top-color:\s*var\(--cc-border-strong\)\s*;/s,
    );
    expect(css).toMatch(
      /\.cc-editor-pane:not\(\.is-active-pane\)\s+\.cc-editor-tab\.is-active\s+\.cc-editor-tab-btn\s*\{[^}]*color:\s*var\(--cc-text\)\s*;/s,
    );

    // Auxiliary window header typography unified with Pretendard UI (--cc-font-ui, 12.5px) & scope icon color
    const auxTitleRule = css.match(/\.cc-aux-title\s*\{([^}]*)\}/s)?.[1] ?? '';
    expect(auxTitleRule).toMatch(/font-family:\s*var\(--cc-font-ui\)\s*;/);
    expect(auxTitleRule).toMatch(/font-size:\s*12\.5px\s*;/);
    expect(auxTitleRule).toMatch(/font-weight:\s*500\s*;/);
    expect(auxTitleRule).toMatch(/letter-spacing:\s*-0\.01em\s*;/);
    expect(css).toMatch(/\.cc-tab-icon-scope\s*\{[^}]*color:\s*var\(--cc-accent-text\)\s*;/s);
    expect(css).toMatch(/\.cc-docked-body\s*\{[^}]*position:\s*relative\s*;/s);
    expect(css).toMatch(/\.cc-tech-overlay\s*\{[^}]*position:\s*absolute\s*;[^}]*inset:\s*0\s*;/s);
    expect(css).toMatch(/\.cc-pipeline-overlay\s*\{[^}]*position:\s*absolute\s*;[^}]*inset:\s*0\s*;/s);
  });

  it('contains native dialog scroll containment and removes legacy custom modal backdrop classes', () => {
    const css = readText(STYLES_CSS_PATH);

    expect(css).toMatch(/dialog:modal\s*\{[^}]*overscroll-behavior:\s*contain\s*;/s);
    expect(css).toMatch(
      /dialog::backdrop\s*\{[^}]*overflow:\s*hidden\s*;[^}]*overscroll-behavior:\s*contain\s*;/s,
    );

    // Legacy wrapper backdrop classes should be removed after native <dialog> migration
    expect(css).not.toMatch(/\.cc-explorer-modal-backdrop\b/);
    expect(css).not.toMatch(/\.cc-verify-clear-modal-backdrop\b/);
    expect(css).not.toMatch(/\.cc-stage-goal-dialog-backdrop\b/);

    // Must not unconditionally set display on dialog outside [open]
    const saveManagerRule = css.match(/\.cc-save-manager-modal\s*\{([^}]*)\}/s)?.[1] ?? '';
    expect(saveManagerRule).not.toMatch(/\bdisplay\s*:/);
    expect(css).toMatch(/\.cc-save-manager-modal\[open\]\s*\{[^}]*display:\s*flex\s*;/s);
  });

  it('styles DiagnosticsDrawer tablist with forced-colors-safe underline, single-row horizontal scroll, and fade hint', () => {
    const css = readText(STYLES_CSS_PATH);

    // Scoped @property declarations for scroll-driven edge fades
    expect(css).toMatch(/@property\s+--cc-diag-fade-start\s*\{/);
    expect(css).toMatch(/@property\s+--cc-diag-fade-end\s*\{/);

    const tabListRule = css.match(/\.cc-diag-tab-list\s*\{([^}]*)\}/s)?.[1] ?? '';
    expect(tabListRule).toMatch(/flex-wrap:\s*nowrap\s*;/);
    expect(tabListRule).toMatch(/overflow-x:\s*auto\s*;/);
    expect(tabListRule).toMatch(/animation-timeline:\s*scroll\(self inline\)\s*;/);
    expect(tabListRule).toMatch(/mask\s*:/);
    expect(tabListRule).not.toMatch(/scrollbar-width:\s*none\s*;/);

    const tabRule = css.match(/\.cc-diag-tab\s*\{([^}]*)\}/s)?.[1] ?? '';
    expect(tabRule).toMatch(/flex:\s*none\s*;/);
    expect(tabRule).toMatch(/white-space:\s*nowrap\s*;/);

    // Non-color active indicator via pseudo-element border underline (Forced Colors safe)
    expect(css).toMatch(
      /\.cc-diag-tab\[aria-selected="true"\]::after\s*\{[^}]*border-block-end:\s*2px\s+solid\s+var\(--cc-accent-border\)\s*;/s,
    );
    expect(css).toMatch(/\.cc-diag-tab\[aria-disabled="true"\]/);
  });
});
