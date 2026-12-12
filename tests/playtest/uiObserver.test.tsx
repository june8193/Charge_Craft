// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { CodeMirrorEditor } from '../../src/renderer/workbench/CodeMirrorEditor';
import { observeVisibleUi } from './uiObserver';

function mockRect(el: Element, rect: { top: number; left: number; width: number; height: number }) {
  Object.defineProperty(el, 'getBoundingClientRect', {
    configurable: true,
    value: () => ({
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
      right: rect.left + rect.width,
      bottom: rect.top + rect.height,
      x: rect.left,
      y: rect.top,
      toJSON: () => rect,
    }),
  });
}

describe('uiObserver & CodeMirror full-buffer seam', () => {
  it('reads the full 200-line CodeMirror buffer via non-visual __cmView seam without altering visual DOM', () => {
    const lines = Array.from({ length: 200 }, (_, i) => `int line_${i + 1} = ${i + 1};`);
    const longCode = lines.join('\n');

    const { container } = render(
      <CodeMirrorEditor value={longCode} onChange={vi.fn()} filePath="src/main.c" />,
    );

    const host = container.querySelector('[data-testid="codemirror-editor"]') as
      | (HTMLElement & { __cmView?: unknown })
      | null;
    expect(host).not.toBeNull();
    expect(host?.__cmView).toBeDefined();

    // Simulate viewport virtualization where .cm-content only renders a few lines in DOM
    const cmContent = container.querySelector('.cm-content');
    if (cmContent) {
      cmContent.textContent = 'int line_1 = 1;\nint line_2 = 2;';
    }

    const root = document.createElement('div');
    root.setAttribute('data-testid', 'docked-workbench-shell');
    root.appendChild(container);
    document.body.appendChild(root);

    try {
      const obs = observeVisibleUi(document, window);
      expect(obs.screen).toBe('workbench');
      expect(obs.editor.code).toBe(longCode);
      expect(obs.editor.code?.split('\n')).toHaveLength(200);
    } finally {
      root.remove();
    }
  });

  it('extracts home screen state when home-screen is visible', () => {
    document.body.innerHTML = `
      <div data-testid="home-screen">
        <button data-testid="home-continue-btn">이어하기</button>
        <span data-testid="home-continue-save-name">Save 1</span>
        <span data-testid="home-continue-meta">Stage 1-1 · 1/25 Cleared</span>
        <span data-testid="home-continue-cert">Ch 1 Certified</span>
      </div>
    `;

    const obs = observeVisibleUi(document, window);
    expect(obs.screen).toBe('home');
    expect(obs.home).toEqual({
      continueEnabled: true,
      saveName: 'Save 1',
      continueMeta: 'Stage 1-1 · 1/25 Cleared',
      continueCert: 'Ch 1 Certified',
    });

    document.body.innerHTML = '';
  });

  it('extracts workbench modals, sidebars, tabs, testbed, bottom panel without internal spoilers', () => {
    document.body.innerHTML = `
      <div data-testid="docked-workbench-shell">
        <div class="cc-top-hud">
          <div class="cc-hud-modes">
            <button class="is-active">Lab &amp; Code</button>
            <button>Build Pipeline</button>
          </div>
          <span class="cc-hud-badge">Ch 1 Certified</span>
        </div>
        <div data-testid="explorer-sidebar">
          <div data-testid="explorer-file-src/main.c">src/main.c</div>
        </div>
        <div data-testid="mission-briefing-panel">Turn on STATUS LED on Pin 1</div>
        <div data-testid="editor-tab-bar-primary">
          <button data-testid="editor-tab-primary-0" class="is-active">src/main.c</button>
        </div>
        <div data-testid="codemirror-editor">
          <div class="cm-content">int main(void) { return 0; }</div>
        </div>
        <div data-testid="testbed-stage">
          <span data-testid="testbed-status">RUNNING</span>
          <div data-testid="testbed-clock">10 MHz · 12.0 ms</div>
          <div data-testid="testbed-led-status">ON</div>
          <div data-testid="testbed-led-fault">OFF</div>
          <div data-testid="testbed-contactor-coil">OPEN</div>
          <div data-testid="testbed-aux-indicator">OFF</div>
          <div data-testid="testbed-analog-presets">CP: 9000 mV</div>
          <div data-testid="testbed-evse-controls">
            <span data-testid="testbed-cp-state-badge">STATE B</span>
            <span data-testid="testbed-cp-duty-badge">25%</span>
            <span data-testid="testbed-pp-state-badge">32A</span>
          </div>
          <div data-testid="testbed-verify-feedback-card">
            <span class="cc-verify-status">FAIL</span>
            <p>Pin 1 output remained LOW</p>
          </div>
        </div>
        <section data-testid="diagnostics-drawer">
          <div data-testid="diagnostic-card-0">error: expected ';'</div>
          <pre data-testid="uart-serial-output">BOOT OK</pre>
        </section>
        <footer data-testid="workbench-status-bar">
          <span data-testid="status-bar-stage">Stage 0-1</span>
          <span data-testid="status-bar-mcu">MCU: IDLE</span>
          <span data-testid="status-bar-diag">1 errors</span>
          <span data-testid="status-bar-memory">Flash 1KB · SRAM 0KB</span>
        </footer>
        <div data-testid="stage-goal-dialog">
          <h2>Stage 0-1 Goal</h2>
          <p>Configure Pin 1 as output</p>
        </div>
      </div>
    `;

    const obs = observeVisibleUi(document, window);
    expect(obs.screen).toBe('workbench');
    expect(obs.hud.activeMode).toBe('Lab & Code');
    expect(obs.hud.badges).toEqual(['Ch 1 Certified']);
    expect(obs.statusBar.stage).toBe('Stage 0-1');
    expect(obs.leftSidebar.explorerFiles).toContain('src/main.c');
    expect(obs.leftSidebar.briefingText).toContain('Turn on STATUS LED');
    expect(obs.editor.activeFile).toBe('src/main.c');
    expect(obs.editor.tabs).toHaveLength(1);
    expect(obs.testbed.status).toBe('RUNNING');
    expect(obs.testbed.leds.statusLed).toBe('ON');
    expect(obs.testbed.analogVoltagesText).toBe('CP: 9000 mV');
    expect(obs.testbed.evse?.cpState).toBe('STATE B');
    expect(obs.testbed.evse?.cpDuty).toBe('25%');
    expect(obs.testbed.evse?.ppState).toBe('32A');
    expect(obs.testbed.verifyFeedback.visible).toBe(true);
    expect(obs.testbed.verifyFeedback.text).toContain('Pin 1 output remained LOW');
    expect(obs.bottomPanel.diagnostics).toEqual(["error: expected ';'"]);
    expect(obs.bottomPanel.uartOutput).toBe('BOOT OK');
    expect(obs.modals.stageGoalDialog?.visible).toBe(true);
    expect(obs.modals.stageGoalDialog?.text).toContain('Configure Pin 1 as output');

    // Ensure no internal grading/curriculum keys are exposed
    const serialized = JSON.stringify(obs);
    expect(serialized).not.toContain('golden');
    expect(serialized).not.toContain('expectedOutputs');

    document.body.innerHTML = '';
  });

  it('detects zero_size, viewport_clip, and spotlight_mismatch layout anomalies', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });

    document.body.innerHTML = `
      <div data-testid="docked-workbench-shell">
        <button data-testid="verify-btn">Verify</button>
        <div data-testid="stage-goal-dialog">Goal Dialog</div>
        <div data-testid="spotlight-overlay">
          <div data-testid="spotlight-cutout" data-spotlight-targets='[data-testid="verify-btn"]'></div>
          <div data-testid="spotlight-tooltip">Tooltip</div>
        </div>
      </div>
    `;

    const verifyBtn = document.querySelector('[data-testid="verify-btn"]')!;
    const dialog = document.querySelector('[data-testid="stage-goal-dialog"]')!;
    const cutout = document.querySelector('[data-testid="spotlight-cutout"]')!;
    const tooltip = document.querySelector('[data-testid="spotlight-tooltip"]')!;

    // 1. zero_size on verify-btn? No, let's give verifyBtn valid rect and make tooltip 0x0 or dialog clipped
    mockRect(verifyBtn, { top: 200, left: 900, width: 100, height: 32 });
    // Clipped dialog extending beyond 1280px width
    mockRect(dialog, { top: 100, left: 1000, width: 400, height: 200 });
    // Cutout far away from verifyBtn (mismatch)
    mockRect(cutout, { top: 50, left: 50, width: 100, height: 32 });
    // 0x0 tooltip
    mockRect(tooltip, { top: 100, left: 100, width: 0, height: 0 });

    const obs = observeVisibleUi(document, window);
    const kinds = obs.layoutAnomalies.map((a) => a.kind);
    expect(kinds).toContain('viewport_clip');
    expect(kinds).toContain('spotlight_mismatch');
    expect(kinds).toContain('zero_size');

    document.body.innerHTML = '';
  });
});
