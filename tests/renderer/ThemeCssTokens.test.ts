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

function srgbChannelToLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const clean = hex.trim().replace(/^#/, '');
  expect(clean).toMatch(/^[0-9a-f]{6}$/i);
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return (
    0.2126 * srgbChannelToLinear(r) +
    0.7152 * srgbChannelToLinear(g) +
    0.0722 * srgbChannelToLinear(b)
  );
}

function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function readHexToken(block: string, tokenName: string): string {
  const value = block.match(new RegExp(`${escapeRegExp(tokenName)}\\s*:\\s*(#[0-9a-f]{6})\\s*;`, 'i'))?.[1];
  expect(value, `Expected ${tokenName} hex token`).toBeDefined();
  return value!;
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

  it('uses standard scrollbar-color/scrollbar-width with >= 3:1 contrast and prefers-contrast: more overrides without conflicting ::-webkit-scrollbar rules', () => {
    const css = readText(STYLES_CSS_PATH);
    const rootBlock = css.match(/:root\s*\{([^}]*)\}/s)?.[1] ?? '';

    // No conflicting ::-webkit-scrollbar* rules anywhere in the stylesheet
    expect(css).not.toMatch(/::-webkit-scrollbar/);

    // Standard CSS-variable-driven scrollbar properties
    expect(css).toMatch(
      /\*\s*\{[^}]*scrollbar-width:\s*thin\s*;[^}]*scrollbar-color:\s*var\(--cc-scrollbar-thumb\)\s+var\(--cc-scrollbar-track\)\s*;/s,
    );
    expect(css).not.toMatch(/transition[^;]*scrollbar-color/i);

    const thumbHex = readHexToken(rootBlock, '--cc-scrollbar-thumb');
    expect(rootBlock).toMatch(/--cc-scrollbar-track\s*:/);

    // WCAG 1.4.11 Non-text Contrast (>= 3:1) against app dark background #18181b and core surfaces
    expect(contrastRatio(thumbHex, '#18181b')).toBeGreaterThanOrEqual(3);
    for (const surfaceToken of ['--cc-bg', '--cc-panel', '--cc-chrome']) {
      expect(contrastRatio(thumbHex, readHexToken(rootBlock, surfaceToken))).toBeGreaterThanOrEqual(3);
    }

    // @media (prefers-contrast: more) overrides scrollbar & contrast tokens
    const highContrastBlock =
      css.match(/@media\s*\(\s*prefers-contrast\s*:\s*more\s*\)\s*\{([^}]*\{[^}]*\}[^}]*)\}/s)?.[1] ??
      '';
    expect(highContrastBlock).toMatch(/:root\s*\{/);
    const hcThumb = readHexToken(highContrastBlock, '--cc-scrollbar-thumb');
    const hcTrack = readHexToken(highContrastBlock, '--cc-scrollbar-track');
    expect(contrastRatio(hcThumb, hcTrack)).toBeGreaterThanOrEqual(7);
    expect(contrastRatio(hcThumb, '#18181b')).toBeGreaterThanOrEqual(7);
    expect(highContrastBlock).toMatch(/--cc-border\s*:/);
    expect(highContrastBlock).toMatch(/--cc-border-strong\s*:/);
    expect(highContrastBlock).toMatch(/--cc-muted\s*:/);
    expect(highContrastBlock).toMatch(/--cc-text-muted\s*:/);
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

  it('handles all 4 keyframe animations and spatial transitions with individual prefers-reduced-motion rules without global 0.01ms hacks', () => {
    const css = readText(STYLES_CSS_PATH);

    // Forbid global 0.01ms reduced-motion hack
    expect(css).not.toMatch(/0\.01ms/i);
    expect(css).not.toMatch(/\*\s*,\s*\*::before/i);

    const reducedMotionRules = Array.from(
      css.matchAll(
        /@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)\s*\{((?:[^{}]*\{[^{}]*\})+)\s*\}/gs,
      ),
      (m) => m[1],
    ).join('\n');

    expect(reducedMotionRules.length).toBeGreaterThan(0);

    // 1. cc-spin (.cc-update-spinner): slowed down rather than stopped abruptly
    expect(reducedMotionRules).toMatch(
      /\.cc-update-spinner\s*\{[^}]*animation-duration:\s*[4-9]s\s*;/s,
    );

    // 2. cc-pcb-flow (.cc-pcb-trace-flow.is-active): stops marching while staying visibly active
    expect(reducedMotionRules).toMatch(
      /\.cc-pcb-trace-flow\.is-active\s*\{[^}]*animation:\s*none\s*;[^}]*stroke-dasharray:\s*none\s*;/s,
    );

    // 3. cc-pcb-pulse (.cc-pcb-trace-pulse.is-pulsing): stops pulse and avoids frozen dash
    expect(reducedMotionRules).toMatch(
      /\.cc-pcb-trace-pulse\.is-pulsing\s*\{[^}]*animation:\s*none\s*;[^}]*stroke:\s*transparent\s*;/s,
    );

    // 4. cc-verify-pulse (.cc-verify-tick-cell.is-running): stops opacity pulse
    expect(reducedMotionRules).toMatch(
      /\.cc-verify-tick-cell\.is-running\s*\{[^}]*animation:\s*none\s*;/s,
    );

    // Spatial + color hybrid transitions: drop spatial props while keeping color/background/border transitions
    const colorPreservingSelectors = [
      { selector: '.cc-hud-btn', keepProp: 'background-color', dropProp: 'transform', nudgeSelector: '.cc-hud-btn:active:not(:disabled)' },
      { selector: '.cc-win-btn', keepProp: 'background-color', dropProp: 'transform', nudgeSelector: '.cc-win-btn:active:not(:disabled)' },
      { selector: '.cc-sandbox-btn', keepProp: 'background-color', dropProp: 'transform', nudgeSelector: '.cc-sandbox-btn:active:not(:disabled)' },
      { selector: '.cc-preset-btn', keepProp: 'background-color', dropProp: 'transform', nudgeSelector: '.cc-preset-btn:active:not(:disabled)' },
      { selector: '.cc-editor-tab-btn', keepProp: 'background-color', dropProp: 'transform', nudgeSelector: '.cc-editor-tab-btn:active' },
      { selector: '.cc-spotlight-btn', keepProp: 'background-color', dropProp: 'transform', nudgeSelector: '.cc-spotlight-btn:active:not(:disabled)' },
      { selector: '.cc-home-btn', keepProp: 'background-color', dropProp: 'transform', nudgeSelector: '.cc-home-btn:active:not(:disabled)' },
      { selector: '.cc-tech-node', keepProp: 'border-color', dropProp: 'transform', nudgeSelector: '.cc-tech-node:hover' },
      { selector: '.cc-tech-edge-path', keepProp: 'stroke', dropProp: 'stroke-width', nudgeSelector: null },
      { selector: '.cc-pcb-coil-arm', keepProp: 'stroke', dropProp: 'all', nudgeSelector: null },
    ];
    for (const { selector, keepProp, dropProp, nudgeSelector } of colorPreservingSelectors) {
      const escaped = escapeRegExp(selector);
      const match = reducedMotionRules.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`, 's'));
      expect(match, `Missing reduced-motion override for ${selector}`).not.toBeNull();
      const transitionDecl = match![1].match(/transition\s*:\s*([^;]+);/)?.[1] ?? '';
      expect(transitionDecl, `${selector} should preserve ${keepProp} transition`).toContain(
        keepProp,
      );
      expect(transitionDecl, `${selector} should drop ${dropProp} transition`).not.toContain(
        dropProp,
      );

      if (nudgeSelector) {
        const escapedNudge = escapeRegExp(nudgeSelector);
        expect(reducedMotionRules, `Missing transform: none for ${nudgeSelector}`).toMatch(
          new RegExp(`${escapedNudge}\\s*\\{[^}]*transform:\\s*none\\s*;`, 's'),
        );
      }
    }

    // Pure geometric/spatial transitions disabled under reduced motion
    for (const selector of [
      '.cc-tech-progress-fill',
      '.cc-update-progress-fill',
      '.cc-spotlight-cutout',
      '.cc-mermaid-canvas',
    ]) {
      const escaped = escapeRegExp(selector);
      expect(reducedMotionRules, `Missing transition: none for ${selector}`).toMatch(
        new RegExp(`${escaped}\\s*\\{[^}]*transition:\\s*none\\s*;`, 's'),
      );
    }
  });

  it('gates inline concept anchor positioning with @supports, keeps tooltip hoverable, and avoids Chromium 143+ CSS', () => {
    const css = readText(STYLES_CSS_PATH);

    // Forbidden Chromium 143+ CSS feature
    expect(css).not.toMatch(/container-type\s*:\s*anchored/i);

    // Popover/tooltip anchor positioning gated inside @supports (position-area: ...)
    const supportsBlocks = Array.from(
      css.matchAll(/@supports\s*\(\s*position-area\s*:[^)]+\)\s*\{((?:[^{}]*\{[^{}]*\})+)\s*\}/gs),
      (m) => m[1],
    ).join('\n');

    expect(supportsBlocks.length).toBeGreaterThan(0);
    expect(supportsBlocks).toMatch(
      /\.cc-concept-tooltip\[popover\],\s*\.cc-concept-popover\[popover\]\s*\{[^}]*position-area\s*:/s,
    );
    expect(supportsBlocks).toMatch(
      /\.cc-concept-tooltip\[popover\],\s*\.cc-concept-popover\[popover\]\s*\{[^}]*position-try-fallbacks\s*:/s,
    );
    expect(supportsBlocks).toMatch(
      /\.cc-concept-tooltip\[popover\],\s*\.cc-concept-popover\[popover\]\s*\{[^}]*inset\s*:\s*auto/s,
    );
    expect(supportsBlocks).toMatch(/\.cc-concept-tooltip\[popover\][^{]*\{[^}]*position-anchor\s*:\s*--cc-concept-tooltip-anchor/s);
    expect(supportsBlocks).toMatch(/\.cc-concept-popover\[popover\][^{]*\{[^}]*position-anchor\s*:\s*--cc-concept-popover-anchor/s);

    // Base .cc-concept-popover and .cc-concept-tooltip rules must NOT unconditionally set inset: auto or margin: 0
    const basePopoverMatch = css.match(/\n\.cc-concept-popover\s*\{([^}]*)\}/s);
    expect(basePopoverMatch).not.toBeNull();
    expect(basePopoverMatch![1]).not.toMatch(/\binset\s*:\s*auto\b/);
    expect(basePopoverMatch![1]).not.toMatch(/\bmargin\s*:\s*0\b/);

    // WCAG 1.4.13: tooltip must be hoverable (pointer-events: auto) with a hover bridge
    const baseTooltipMatch = css.match(/\n\.cc-concept-tooltip\s*\{([^}]*)\}/s);
    expect(baseTooltipMatch).not.toBeNull();
    expect(baseTooltipMatch![1]).toMatch(/pointer-events\s*:\s*auto\s*;/);
    expect(baseTooltipMatch![1]).not.toMatch(/\binset\s*:\s*auto\b/);
    expect(css).toMatch(/\.cc-concept-tooltip::before\s*\{[^}]*inset\s*:/s);
  });

  it('styles responsive sticky tables with container queries and applies content-visibility: auto only to off-screen bulk sections', () => {
    const css = readText(STYLES_CSS_PATH);

    // Table wrapper provides keyboard-scrollable container query context
    const tableWrapMatch = css.match(/\.cc-table-wrap\s*\{([^}]*)\}/s);
    expect(tableWrapMatch).not.toBeNull();
    expect(tableWrapMatch![1]).toMatch(/overflow\s*:\s*auto\s*;/);
    expect(tableWrapMatch![1]).toMatch(/container-type\s*:\s*inline-size\s*;/);
    expect(tableWrapMatch![1]).toMatch(/max-block-size\s*:/);
    expect(css).toMatch(/\.cc-table-wrap:focus-visible\s*\{[^}]*outline\s*:/s);

    // Sticky thead with separate border-collapse and opaque header background
    const tableRuleMatch = css.match(/\.cc-responsive-table\s*\{([^}]*)\}/s);
    expect(tableRuleMatch).not.toBeNull();
    expect(tableRuleMatch![1]).toMatch(/border-collapse\s*:\s*separate\s*;/);
    expect(tableRuleMatch![1]).toMatch(/border-spacing\s*:\s*0\s*;/);

    const stickyTheadMatch = css.match(/\.cc-responsive-table\s+thead\s*\{([^}]*)\}/s);
    expect(stickyTheadMatch).not.toBeNull();
    expect(stickyTheadMatch![1]).toMatch(/position\s*:\s*sticky\s*;/);
    expect(stickyTheadMatch![1]).toMatch(/inset-block-start\s*:\s*0\s*;/);
    expect(css).toMatch(/\.cc-responsive-table\s+thead\s+th\s*\{[^}]*background\s*:/s);

    // @container stacked layout hides thead and injects accessible cell labels
    const containerRuleMatch = css.match(
      /@container\s*\(\s*width\s*<\s*520px\s*\)\s*\{((?:[^{}]*\{[^{}]*\})+)\s*\}/s,
    );
    expect(containerRuleMatch).not.toBeNull();
    const containerBody = containerRuleMatch![1];
    expect(containerBody).toMatch(/\.cc-responsive-table\s+thead\s*\{[^}]*display:\s*none\s*;/s);
    expect(containerBody).toMatch(/\.cc-responsive-table,\s*\.cc-responsive-table\s+thead,\s*\.cc-responsive-table\s+tbody,\s*\.cc-responsive-table\s+tr,\s*\.cc-responsive-table\s+td\s*\{[^}]*display:\s*block\s*;/s);
    expect(containerBody).not.toMatch(/\.cc-responsive-table\s+tbody\s+td\s*\{[^}]*display:\s*grid\s*;/s);
    expect(containerBody).toMatch(/\.cc-responsive-table\s+tbody\s+td:first-child\s*\{[^}]*border:\s*none\s*;/s);
    expect(css).toMatch(/\.cc-canfd-monitor\s*\{[^}]*block-size:\s*100%\s*;/s);
    expect(css).toMatch(/\.cc-canfd-monitor\s*>\s*\.cc-table-wrap\s*\{[^}]*flex:\s*1\s*;[^}]*min-block-size:\s*0\s*;/s);
    expect(containerBody).toMatch(
      /\.cc-responsive-table\s+td\[data-label\]::before\s*\{[^}]*content:\s*attr\(data-label\)/s,
    );

    // Off-screen bulk deferral pairs content-visibility: auto with contain-intrinsic-size
    const deferredMatch = css.match(/\.cc-offscreen-deferred\s*\{([^}]*)\}/s);
    expect(deferredMatch).not.toBeNull();
    expect(deferredMatch![1]).toMatch(/content-visibility\s*:\s*auto\s*;/);
    expect(deferredMatch![1]).toMatch(/contain-intrinsic-size\s*:/);

    // Stacked frame log rows beyond initial fold also defer rendering
    expect(containerBody).toMatch(
      /\.cc-canfd-table\s+tbody\s+tr:nth-child\(n\s*\+\s*21\)\s*\{[^}]*content-visibility:\s*auto\s*;[^}]*contain-intrinsic-size\s*:/s,
    );

    // Above-the-fold base containers must NOT use content-visibility: auto
    for (const selector of [
      '\\.cc-ds-article',
      '\\.cc-ds-reg-card',
      '\\.cc-table-wrap',
      '\\.cc-canfd-monitor',
      '\\.cc-diag-body',
      '\\.cc-editor-doc-view',
      '\\.cc-pipeline-overlay',
    ]) {
      const ruleMatch = css.match(new RegExp(`\\n${selector}\\s*\\{([^}]*)\\}`, 's'));
      if (ruleMatch) {
        expect(ruleMatch[1], `${selector} must not apply content-visibility: auto`).not.toMatch(
          /content-visibility\s*:\s*auto/i,
        );
      }
    }
  });
});
