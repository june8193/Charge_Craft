// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { EditorView } from '@codemirror/view';
import { CodeMirrorEditor } from '../../src/renderer/workbench/CodeMirrorEditor';

afterEach(() => {
  cleanup();
});

function collectInjectedCssText(): string {
  return Array.from(document.head.querySelectorAll('style'))
    .map((styleEl) => styleEl.textContent ?? '')
    .join('\n');
}

describe('CodeMirrorEditor font ligatures', () => {
  it('disables font ligatures on .cm-scroller so operators like != render as separate ASCII characters', () => {
    render(<CodeMirrorEditor value="if (a != b && c <= d) {}" onChange={vi.fn()} />);

    const editorHost = screen.getByTestId('codemirror-editor');
    const scroller = editorHost.querySelector('.cm-scroller') as HTMLElement | null;
    expect(scroller).not.toBeNull();

    const computed = window.getComputedStyle(scroller!);
    expect(computed.fontVariantLigatures).toBe('none');

    const featureSettings = computed.fontFeatureSettings;
    if (featureSettings && featureSettings !== 'normal') {
      expect(featureSettings).toContain('liga');
      expect(featureSettings).toContain('0');
      expect(featureSettings).toContain('calt');
    } else {
      // jsdom does not always populate computed fontFeatureSettings from style-mod <style> tags
      const cssText = collectInjectedCssText();
      expect(cssText).toMatch(/\.cm-scroller\s*\{[^}]*font-variant-ligatures:\s*none/i);
      expect(cssText).toMatch(/\.cm-scroller\s*\{[^}]*font-feature-settings:\s*["']liga["']\s*0\s*,\s*["']calt["']\s*0/i);
    }
  });

  it('preserves != as two ASCII characters in the document', () => {
    const onChange = vi.fn();
    render(<CodeMirrorEditor value="if (a  b) {}" onChange={onChange} />);

    const editorHost = screen.getByTestId('codemirror-editor') as HTMLDivElement & {
      __cmView?: EditorView;
    };
    const view = editorHost.__cmView;
    expect(view).toBeDefined();

    view!.dispatch({
      changes: { from: 6, to: 6, insert: '!=' },
    });

    expect(view!.state.doc.toString()).toBe('if (a != b) {}');
    expect(view!.state.doc.toString()).not.toContain('≠');
    expect(onChange).toHaveBeenCalledWith('if (a != b) {}');
  });
});
