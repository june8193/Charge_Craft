// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { EditorView } from '@codemirror/view';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { InMemoryStorage } from '../../src/core/persistence/WorkspacePersistence';
import { STAGE_1_1_STARTER_MAIN_C } from '../../src/core/starter/starterFiles';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { createWorkspaceService } from '../../src/main/workspaceService';
import type { WorkspaceBridgeApi } from '../../src/main/ipcContract';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';

function createPersistentRealBridge(storage: InMemoryStorage): WorkspaceBridgeApi {
  const service = createWorkspaceService(storage, new NativeCompilerToolchain());
  return {
    loadWorkspace: (viewport) => service.load(viewport),
    saveWorkspace: (payload) => service.save(payload),
    buildProject: (playerFiles, stageId, buildConfig) =>
      service.build(playerFiles, stageId, buildConfig),
    buildVerify: (playerFiles, stageId, cachedMainObjectBytes, buildConfig) =>
      service.buildVerify(playerFiles, stageId, cachedMainObjectBytes, buildConfig),
  };
}

const GOLDEN_0_1_FIRMWARE = `#include <stdint.h>

#define GPIO_DIR (*(volatile uint32_t *)0x40001000u)
#define GPIO_OUT (*(volatile uint32_t *)0x40001004u)

void tutorial_turn_on_status_led(void) {
  GPIO_DIR |= (1u << 1);
  GPIO_OUT |= (1u << 1);
}

int main(void) {
  tutorial_turn_on_status_led();
  while (1) {
  }
  return 0;
}
`;

const BROKEN_SYNTAX_FIRMWARE = `int main(void) {
  return 0 // missing semicolon
}
`;

describe('WorkbenchShell Verify Feedback Inline Card Integration', () => {
  it('shows PASS inline card on 0-1 Verify pass, marks stale on code edit, navigates to 1-1 and resets card', async () => {
    const storage = new InMemoryStorage();
    const bridge = createPersistentRealBridge(storage);
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: { ...initial.layout, activeStageId: '0-1' },
      playerFiles: [{ path: 'src/main.c', content: GOLDEN_0_1_FIRMWARE, mtimeSeq: 2 }],
    });

    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('verify-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('verify-btn'));

    await waitFor(
      () => {
        expect(screen.getByTestId('testbed-verify-feedback-card')).toBeInTheDocument();
      },
      { timeout: 10000 },
    );

    const card = screen.getByTestId('testbed-verify-feedback-card');
    expect(card).toHaveTextContent('PASS');
    expect(card).toHaveTextContent('2/2 통과');
    expect(screen.getByTestId('verify-feedback-scenario-1')).toHaveTextContent('✓');
    expect(screen.getByTestId('verify-feedback-scenario-2')).toHaveTextContent('✓');
    expect(screen.getByTestId('verify-feedback-next-stage-btn')).toHaveTextContent('1-1');
    expect(screen.getByTestId('verify-feedback-tech-tree-btn')).toBeInTheDocument();
    expect(screen.queryByTestId('verify-feedback-stale-badge')).not.toBeInTheDocument();

    // Editing code keeps the inline card visible and shows stale badge
    const cmContent = screen.getByTestId('codemirror-editor').querySelector('.cm-content');
    const view = EditorView.findFromDOM(cmContent as HTMLElement)!;
    act(() => {
      view.dispatch({
        changes: { from: 0, insert: '// edited after verify\n' },
      });
    });

    await waitFor(() => {
      expect(screen.getByTestId('verify-feedback-stale-badge')).toHaveTextContent(
        '코드 수정됨 · 재검증 필요',
      );
    });

    // Clicking next stage CTA switches to 1-1 and resets the inline card
    fireEvent.click(screen.getByTestId('verify-feedback-next-stage-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('testbed-stage')).toHaveTextContent('TESTBED // STAGE 1-1');
    });
    expect(screen.queryByTestId('testbed-verify-feedback-card')).not.toBeInTheDocument();
  });

  it('shows FAIL inline card without modal and opens DiagnosticsDrawer on 1-1 scenario failure', async () => {
    const storage = new InMemoryStorage();
    const bridge = createPersistentRealBridge(storage);
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: { ...initial.layout, activeStageId: '1-1' },
      playerFiles: [{ path: 'src/main.c', content: STAGE_1_1_STARTER_MAIN_C, mtimeSeq: 2 }],
    });
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('verify-btn')).toBeInTheDocument();
    });

    // Starter 1-1 firmware has empty TODO stubs -> fails Scenario 1
    fireEvent.click(screen.getByTestId('verify-btn'));

    await waitFor(
      () => {
        expect(screen.getByTestId('testbed-verify-feedback-card')).toBeInTheDocument();
        expect(screen.getByTestId('diagnostics-drawer')).toBeInTheDocument();
      },
      { timeout: 10000 },
    );

    const card = screen.getByTestId('testbed-verify-feedback-card');
    expect(card).toHaveTextContent('FAIL');
    expect(card).toHaveTextContent(/\d+\/\d+ 통과/);
    expect(screen.getByTestId('verify-feedback-scenario-1')).toHaveTextContent('✕');
    expect(screen.getByTestId('verify-feedback-diag-btn')).toHaveTextContent('진단 보기');
  });

  it('shows BUILD ERROR inline card and opens DiagnosticsDrawer on compile error', async () => {
    const storage = new InMemoryStorage();
    const bridge = createPersistentRealBridge(storage);
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: { ...initial.layout, activeStageId: '1-1' },
      playerFiles: [{ path: 'src/main.c', content: BROKEN_SYNTAX_FIRMWARE, mtimeSeq: 2 }],
    });

    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('verify-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('verify-btn'));

    await waitFor(
      () => {
        expect(screen.getByTestId('testbed-verify-feedback-card')).toBeInTheDocument();
        expect(screen.getByTestId('diagnostics-drawer')).toBeInTheDocument();
      },
      { timeout: 10000 },
    );

    const card = screen.getByTestId('testbed-verify-feedback-card');
    expect(card).toHaveTextContent('BUILD ERROR');
    expect(screen.getByTestId('verify-feedback-build-error-summary')).not.toBeEmptyDOMElement();
    expect(screen.getByTestId('verify-feedback-diag-btn')).toHaveTextContent('진단 패널 보기');
  });
});
