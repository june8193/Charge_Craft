// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { EditorView } from '@codemirror/view';
import { App } from '../../src/renderer/App';
import { createDefaultDockedWorkbenchLayout } from '../../src/core/persistence/DockedWorkbenchLayout';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import type { WorkspaceBridgeApi } from '../../src/main/ipcContract';
import { SimulationClient } from '../../src/renderer/simulation/SimulationClient';
import { getCertStageMetas } from '../../src/core/curriculum/stagePolicyCatalog';
import { CERT_LABEL_BY_ID, formatCertLabel } from '../../src/renderer/workbench/useSaveManager';

describe('Home Screen Save Manager & Switching UI', () => {
  const originalScrollTo = HTMLElement.prototype.scrollTo;

  beforeEach(() => {
    window.chargeCraftApi = undefined;
    HTMLElement.prototype.scrollTo = vi.fn();
  });

  afterEach(() => {
    cleanup();
    window.chargeCraftApi = undefined;
    HTMLElement.prototype.scrollTo = originalScrollTo;
  });

  it('displays recent ok save name, stage, cleared count, and cert in Continue, and disables Continue when no ok save exists', async () => {
    const baseBridge = createInMemoryWorkspaceBridge();
    const quarantinedOnlyBridge: WorkspaceBridgeApi = {
      ...baseBridge,
      listSaves: async () => ({
        lastActiveSaveId: null,
        saves: [
          {
            id: 'save-future',
            name: 'Future Campaign',
            status: 'future_version',
            schemaVersion: 99,
            error: 'Unsupported future schemaVersion 99',
          },
        ],
      }),
    };
    window.chargeCraftApi = quarantinedOnlyBridge;

    const { unmount } = render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('home-screen')).toBeInTheDocument();
    });

    const disabledContinue = screen.getByTestId('home-continue-btn');
    expect(disabledContinue).toBeDisabled();
    expect(disabledContinue).toHaveTextContent(/저장된 진행 기록이 없습니다/);

    unmount();

    // Now test with multiple ok saves: Continue shows recent active ok save's name, stage, cleared count, cert
    const bridge = createInMemoryWorkspaceBridge();
    const viewport = { width: 1280, height: 720 };
    const first = await bridge.createSave!({ name: '실험용 세이브', viewport });
    await bridge.saveWorkspace({
      activeSaveId: first.activeSaveId,
      activeSaveName: '실험용 세이브',
      playerFiles: first.playerFiles,
      layout: { ...createDefaultDockedWorkbenchLayout(viewport), activeStageId: '1-1' },
      stageProgress: { '0-1': { status: 'cleared', verifiedScenarioRev: 1 } },
      buildConfig: first.buildConfig,
    });

    const second = await bridge.createSave!({ name: '메인 캠페인', viewport });
    await bridge.saveWorkspace({
      activeSaveId: second.activeSaveId,
      activeSaveName: '메인 캠페인',
      playerFiles: second.playerFiles,
      layout: { ...createDefaultDockedWorkbenchLayout(viewport), activeStageId: '2-1' },
      stageProgress: {
        '0-1': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-1': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-2': { status: 'cleared', verifiedScenarioRev: 1 },
        'ch1-cert': { status: 'cleared', verifiedScenarioRev: 1 },
      },
      milestoneSnapshots: {
        'ch1-cert': {
          certId: 'ch1-cert',
          capturedAt: '2026-12-01T00:00:00.000Z',
          files: second.playerFiles,
        },
      },
      buildConfig: second.buildConfig,
    });

    window.chargeCraftApi = bridge;
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('home-continue-btn')).toBeEnabled();
    });

    const continueBtn = screen.getByTestId('home-continue-btn');
    expect(continueBtn).toHaveTextContent(/메인 캠페인/);
    expect(continueBtn).toHaveTextContent(/Stage 2-1/);
    expect(continueBtn).toHaveTextContent(/4\/\d+ Cleared/);
    expect(screen.getByTestId('home-continue-cert')).toHaveTextContent('Ch 1 Certified');

    fireEvent.click(continueBtn);

    await waitFor(() => {
      expect(screen.getByTestId('tech-tree-overlay')).toBeInTheDocument();
    });
    expect(screen.getByTestId('tech-node-inspector')).toHaveTextContent(/2-1/);
  });

  it('opens new save name modal on New Game when saves exist, validates empty input, cancels on Escape, and creates non-destructive save at 0-1', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const viewport = { width: 1280, height: 720 };
    const existing = await bridge.createSave!({ name: '기존 캠페인', viewport });
    const customCode = '// existing firmware\nint main(void) { return 42; }\n';
    await bridge.saveWorkspace({
      activeSaveId: existing.activeSaveId,
      activeSaveName: '기존 캠페인',
      playerFiles: [
        ...existing.playerFiles.filter((f) => f.path !== 'src/main.c'),
        { path: 'src/main.c', content: customCode, mtimeSeq: 5 },
      ],
      layout: { ...createDefaultDockedWorkbenchLayout(viewport), activeStageId: '2-1' },
      stageProgress: {
        '0-1': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-1': { status: 'cleared', verifiedScenarioRev: 1 },
        'ch1-cert': { status: 'cleared', verifiedScenarioRev: 1 },
      },
      buildConfig: existing.buildConfig,
    });

    const resetSpy = vi.spyOn(bridge, 'resetWorkspace');
    const createSpy = vi.spyOn(bridge, 'createSave');
    window.chargeCraftApi = bridge;

    const { unmount } = render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('home-screen')).toBeInTheDocument();
    });

    // 1. Open New Save modal
    fireEvent.click(screen.getByTestId('home-new-game-btn'));
    const modal = screen.getByTestId('home-new-save-modal');
    expect(modal).toBeInTheDocument();

    const nameInput = screen.getByTestId('home-new-save-name-input') as HTMLInputElement;
    expect(nameInput.value.trim().length).toBeGreaterThan(0);

    // 2. Empty name validation
    fireEvent.change(nameInput, { target: { value: '   ' } });
    fireEvent.click(screen.getByTestId('home-new-save-confirm-btn'));
    expect(screen.getByTestId('home-new-save-error')).toBeInTheDocument();
    expect(createSpy).not.toHaveBeenCalled();

    // 3. Cancel via native dialog cancel (Escape)
    fireEvent(modal, new Event('cancel', { cancelable: true }));
    expect(screen.queryByTestId('home-new-save-modal')).not.toBeInTheDocument();
    expect(createSpy).not.toHaveBeenCalled();

    // 4. Re-open, enter name, and confirm -> enters Tech Tree (0-1) without resetting existing save
    fireEvent.click(screen.getByTestId('home-new-game-btn'));
    const reopenedInput = screen.getByTestId('home-new-save-name-input') as HTMLInputElement;
    fireEvent.change(reopenedInput, { target: { value: '실험 캠페인' } });
    fireEvent.click(screen.getByTestId('home-new-save-confirm-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('tech-tree-overlay')).toBeInTheDocument();
    });

    expect(resetSpy).not.toHaveBeenCalled();
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({ name: '실험 캠페인' }),
    );
    expect(screen.getByTestId('tech-node-inspector')).toHaveTextContent(/0-1/);
    expect(screen.getByTestId('tech-tree-overlay')).toHaveTextContent(/0 \/ \d+ Cleared/);

    // Verify previous save is still intact
    const listed = await bridge.listSaves!();
    expect(listed.saves).toHaveLength(2);
    const oldSave = await bridge.loadSave!(existing.activeSaveId!, viewport);
    expect(oldSave.playerFiles.find((f) => f.path === 'src/main.c')?.content).toBe(customCode);
    expect(oldSave.layout.activeStageId).toBe('2-1');

    unmount();
  });

  it('supports listing, renaming, duplicating, deleting with confirm, and loading saves in Save Manager modal', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const viewport = { width: 1280, height: 720 };
    const saveA = await bridge.createSave!({ name: '알파 캠페인', viewport });
    await bridge.saveWorkspace({
      activeSaveId: saveA.activeSaveId,
      activeSaveName: '알파 캠페인',
      playerFiles: saveA.playerFiles,
      layout: { ...createDefaultDockedWorkbenchLayout(viewport), activeStageId: '1-2' },
      stageProgress: {
        '0-1': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-1': { status: 'cleared', verifiedScenarioRev: 1 },
      },
      buildConfig: saveA.buildConfig,
    });

    const saveB = await bridge.createSave!({ name: '베타 실험', viewport });
    await bridge.saveWorkspace({
      activeSaveId: saveB.activeSaveId,
      activeSaveName: '베타 실험',
      playerFiles: saveB.playerFiles,
      layout: { ...createDefaultDockedWorkbenchLayout(viewport), activeStageId: '2-1' },
      stageProgress: {
        '0-1': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-1': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-2': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-3': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-4': { status: 'cleared', verifiedScenarioRev: 1 },
        'ch1-cert': { status: 'cleared', verifiedScenarioRev: 1 },
      },
      milestoneSnapshots: {
        'ch1-cert': {
          certId: 'ch1-cert',
          capturedAt: '2026-12-01T12:00:00.000Z',
          files: saveB.playerFiles,
        },
      },
      buildConfig: saveB.buildConfig,
    });

    window.chargeCraftApi = bridge;
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('home-save-manager-btn')).toBeInTheDocument();
    });

    // Open Save Manager native <dialog>
    fireEvent.click(screen.getByTestId('home-save-manager-btn'));
    const modal = screen.getByTestId('save-manager-modal');
    expect(modal.tagName).toBe('DIALOG');
    expect(modal).not.toHaveAttribute('role');
    expect(modal).not.toHaveAttribute('aria-modal');
    expect(modal).toHaveAccessibleName('세이브 관리');
    expect(modal).toBeInTheDocument();

    const saveAId = saveA.activeSaveId!;
    const saveBId = saveB.activeSaveId!;
    const cardA = screen.getByTestId(`save-card-${saveAId}`);
    const cardB = screen.getByTestId(`save-card-${saveBId}`);
    expect(cardA).toHaveTextContent('알파 캠페인');
    expect(cardA).toHaveTextContent(/Stage 1-2/);
    expect(cardB).toHaveTextContent('베타 실험');
    expect(cardB).toHaveTextContent(/Stage 2-1/);
    expect(cardB).toHaveTextContent(/Ch 1 Certified/);
    expect(screen.getByTestId(`save-card-active-badge-${saveBId}`)).toHaveTextContent('활성');

    // 1. Rename Save A
    fireEvent.click(screen.getByTestId(`save-rename-btn-${saveAId}`));
    const renameInput = screen.getByTestId(`save-rename-input-${saveAId}`);
    fireEvent.change(renameInput, { target: { value: '알파 리팩토링' } });
    fireEvent.click(screen.getByTestId(`save-rename-confirm-btn-${saveAId}`));
    await waitFor(() => {
      expect(screen.getByTestId(`save-card-name-${saveAId}`)).toHaveTextContent('알파 리팩토링');
    });

    // 2. Duplicate Save A
    fireEvent.click(screen.getByTestId(`save-duplicate-btn-${saveAId}`));
    await waitFor(() => {
      expect(screen.getByTestId('save-manager-list').querySelectorAll('[data-testid^="save-card-name-"]')).toHaveLength(3);
    });
    expect(screen.getByTestId('save-manager-list')).toHaveTextContent('알파 리팩토링 (복사본)');

    // 3. Delete Save B: cancel first (via native cancel event), then confirm
    fireEvent.click(screen.getByTestId(`save-delete-btn-${saveBId}`));
    expect(screen.getByTestId(`save-delete-confirm-${saveBId}`)).toBeInTheDocument();
    expect(screen.getByTestId(`save-delete-cancel-btn-${saveBId}`)).toHaveAttribute('autofocus');
    const nestedCancel = new Event('cancel', { cancelable: true });
    fireEvent(modal, nestedCancel);
    expect(nestedCancel.defaultPrevented).toBe(true);
    expect(screen.queryByTestId(`save-delete-confirm-${saveBId}`)).not.toBeInTheDocument();
    expect(screen.getByTestId('save-manager-modal')).toBeInTheDocument();
    expect(screen.getByTestId(`save-card-${saveBId}`)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId(`save-delete-btn-${saveBId}`));
    fireEvent.click(screen.getByTestId(`save-delete-cancel-btn-${saveBId}`));
    expect(screen.queryByTestId(`save-delete-confirm-${saveBId}`)).not.toBeInTheDocument();
    expect(screen.getByTestId(`save-card-${saveBId}`)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId(`save-delete-btn-${saveBId}`));
    fireEvent.click(screen.getByTestId(`save-delete-confirm-btn-${saveBId}`));
    await waitFor(() => {
      expect(screen.queryByTestId(`save-card-${saveBId}`)).not.toBeInTheDocument();
    });

    // 4. Load Save A -> closes modal and enters Tech Tree at 1-2
    fireEvent.click(screen.getByTestId(`save-load-btn-${saveAId}`));
    await waitFor(() => {
      expect(screen.getByTestId('tech-tree-overlay')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('save-manager-modal')).not.toBeInTheDocument();
    expect(screen.getByTestId('tech-node-inspector')).toHaveTextContent(/1-2/);
  });

  it('quarantines future_version and corrupt saves in Save Manager with warning badges, disables load/rename/duplicate, and allows delete only', async () => {
    const baseBridge = createInMemoryWorkspaceBridge();
    const viewport = { width: 1280, height: 720 };
    const normal = await baseBridge.createSave!({ name: '정상 세이브', viewport });
    const normalId = normal.activeSaveId!;

    let savesState = [
      ...(await baseBridge.listSaves!()).saves,
      {
        id: 'future-1',
        name: 'Future Save',
        status: 'future_version' as const,
        schemaVersion: 99,
        error: 'Unsupported future schemaVersion 99',
      },
      {
        id: 'corrupt-1',
        name: 'Corrupt Save',
        status: 'corrupt' as const,
        error: 'Invalid JSON in save.json',
      },
    ];

    const deleteSpy = vi.fn(async (saveId: string) => {
      savesState = savesState.filter((s) => s.id !== saveId);
      return {
        lastActiveSaveId: normalId,
        saves: savesState,
      };
    });

    const bridge: WorkspaceBridgeApi = {
      ...baseBridge,
      listSaves: async () => ({
        lastActiveSaveId: normalId,
        saves: savesState,
      }),
      deleteSave: deleteSpy,
    };
    window.chargeCraftApi = bridge;

    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('home-save-manager-btn')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('home-save-manager-btn'));

    expect(screen.getByTestId('save-manager-modal')).toBeInTheDocument();

    // Future version save quarantined
    expect(screen.getByTestId('save-card-status-badge-future-1')).toHaveTextContent(/상위 버전/);
    expect(screen.getByTestId('save-card-warning-future-1')).toHaveTextContent(/99|상위 버전/);
    expect(screen.getByTestId('save-load-btn-future-1')).toBeDisabled();
    expect(screen.getByTestId('save-rename-btn-future-1')).toBeDisabled();
    expect(screen.getByTestId('save-duplicate-btn-future-1')).toBeDisabled();
    expect(screen.getByTestId('save-delete-btn-future-1')).toBeEnabled();

    // Corrupt save quarantined
    expect(screen.getByTestId('save-card-status-badge-corrupt-1')).toHaveTextContent(/손상됨/);
    expect(screen.getByTestId('save-card-warning-corrupt-1')).toHaveTextContent(/Invalid JSON|손상/);
    expect(screen.getByTestId('save-load-btn-corrupt-1')).toBeDisabled();
    expect(screen.getByTestId('save-rename-btn-corrupt-1')).toBeDisabled();
    expect(screen.getByTestId('save-duplicate-btn-corrupt-1')).toBeDisabled();
    expect(screen.getByTestId('save-delete-btn-corrupt-1')).toBeEnabled();

    // Normal save unaffected
    expect(screen.getByTestId(`save-load-btn-${normalId}`)).toBeEnabled();
    expect(screen.getByTestId(`save-rename-btn-${normalId}`)).toBeEnabled();
    expect(screen.getByTestId(`save-duplicate-btn-${normalId}`)).toBeEnabled();
    expect(screen.getByTestId(`save-delete-btn-${normalId}`)).toBeEnabled();

    // Delete corrupt save
    fireEvent.click(screen.getByTestId('save-delete-btn-corrupt-1'));
    fireEvent.click(screen.getByTestId('save-delete-confirm-btn-corrupt-1'));

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith('corrupt-1');
      expect(screen.queryByTestId('save-card-corrupt-1')).not.toBeInTheDocument();
    });
    expect(screen.getByTestId(`save-card-${normalId}`)).toBeInTheDocument();
  });

  it('flushes debounced save, stops simulation, closes aux windows on return to home, and isolates switched save session', async () => {
    const bridge = createInMemoryWorkspaceBridge(new NativeCompilerToolchain());
    const viewport = { width: 1280, height: 800 };

    const runningFirmware = `#include <stdint.h>
#define GPIO_DIR  (*(volatile uint32_t *)0x40001000u)
#define GPIO_BSRR (*(volatile uint32_t *)0x4000100Cu)

int main(void) {
  GPIO_DIR = 0x7u;
  GPIO_BSRR = (1u << 1);
  while (1) {}
  return 0;
}
`;
    const editedFirmwareA = runningFirmware.replace(
      'GPIO_BSRR = (1u << 1);',
      'GPIO_BSRR = (1u << 1); // flushed A',
    );
    const saveBFirmware = '// save B firmware\nint main(void) { return 0; }\n';

    const saveB = await bridge.createSave!({ name: '세이브 B', viewport });
    await bridge.saveWorkspace({
      activeSaveId: saveB.activeSaveId,
      activeSaveName: '세이브 B',
      playerFiles: [
        ...saveB.playerFiles.filter((f) => f.path !== 'src/main.c'),
        { path: 'src/main.c', content: saveBFirmware, mtimeSeq: 2 },
      ],
      layout: { ...createDefaultDockedWorkbenchLayout(viewport), activeStageId: '1-1' },
      stageProgress: { '0-1': { status: 'cleared', verifiedScenarioRev: 1 } },
      buildConfig: saveB.buildConfig,
    });

    const saveA = await bridge.createSave!({ name: '세이브 A', viewport });
    await bridge.saveWorkspace({
      activeSaveId: saveA.activeSaveId,
      activeSaveName: '세이브 A',
      playerFiles: [
        ...saveA.playerFiles.filter((f) => f.path !== 'src/main.c'),
        { path: 'src/main.c', content: runningFirmware, mtimeSeq: 2 },
      ],
      layout: {
        ...createDefaultDockedWorkbenchLayout(viewport),
        activeStageId: '1-3',
        bottomPanel: {
          ...createDefaultDockedWorkbenchLayout(viewport).bottomPanel,
          isOpen: true,
          activeTab: 'scope',
        },
      },
      stageProgress: {
        '0-1': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-1': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-2': { status: 'cleared', verifiedScenarioRev: 1 },
      },
      buildConfig: saveA.buildConfig,
    });

    const resetSimSpy = vi.spyOn(SimulationClient.prototype, 'reset');
    const closeAllAuxSpy = vi.spyOn(bridge, 'closeAllAuxiliaryWindows' as keyof WorkspaceBridgeApi);
    window.chargeCraftApi = bridge;

    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('home-continue-btn')).toBeEnabled();
    });

    // Enter Save A
    fireEvent.click(screen.getByTestId('home-continue-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('tech-tree-overlay')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('tech-inspector-go-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toBeInTheDocument();
      expect(screen.getByTestId('sandbox-run-btn')).toBeInTheDocument();
    });

    // Start simulation and pop out scope aux window
    fireEvent.click(screen.getByTestId('sandbox-run-btn'));
    await waitFor(
      () => {
        expect(screen.getByTestId('testbed-led-status')).toHaveAttribute('data-on', 'true');
      },
      { timeout: 4000 },
    );
    fireEvent.click(screen.getByTestId('popout-scope-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('scope-popped-out-placeholder')).toBeInTheDocument();
    });

    // Edit Save A (pending debounced save)
    const cmContent = screen.getByTestId('codemirror-editor').querySelector('.cm-content')!;
    const view = EditorView.findFromDOM(cmContent as HTMLElement)!;
    act(() => {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: editedFirmwareA },
      });
    });
    expect(screen.getByTestId('editor-tab-primary-0')).toHaveTextContent('●');

    // Return to home -> flushes save, stops sim, closes aux windows
    fireEvent.click(screen.getByTestId('titlebar-menu-file'));
    fireEvent.click(screen.getByTestId('titlebar-menuitem-return-to-home'));

    await waitFor(() => {
      expect(screen.getByTestId('home-screen')).toBeInTheDocument();
    });
    expect(resetSimSpy).toHaveBeenCalled();
    expect(closeAllAuxSpy).toHaveBeenCalled();

    // Switch to Save B via Save Manager
    fireEvent.click(screen.getByTestId('home-save-manager-btn'));
    fireEvent.click(screen.getByTestId(`save-load-btn-${saveB.activeSaveId!}`));

    await waitFor(() => {
      expect(screen.getByTestId('tech-tree-overlay')).toBeInTheDocument();
    });
    expect(screen.getByTestId('tech-node-inspector')).toHaveTextContent(/1-1/);

    fireEvent.click(screen.getByTestId('tech-inspector-go-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toBeInTheDocument();
    });
    expect(screen.getByTestId('codemirror-editor').textContent).toContain('// save B firmware');
    expect(screen.getByTestId('editor-tab-primary-0')).not.toHaveTextContent('●');
    expect(screen.getByTestId('testbed-led-status')).toHaveAttribute('data-on', 'false');

    // Verify Save A retained its flushed edit
    const persistedA = await bridge.loadSave!(saveA.activeSaveId!, viewport);
    expect(persistedA.playerFiles.find((f) => f.path === 'src/main.c')?.content).toBe(
      editedFirmwareA,
    );
  }, 15000);

  it('exports a save as .zip and imports a .zip as a new save in Save Manager while rejecting future_version ZIPs', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const viewport = { width: 1280, height: 720 };
    const existing = await bridge.createSave!({ name: '기존 세이브', viewport });
    const existingId = existing.activeSaveId!;

    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    const createObjectUrlMock = vi.fn().mockReturnValue('blob:save-zip');
    const revokeObjectUrlMock = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectUrlMock, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectUrlMock, configurable: true });

    try {
      window.chargeCraftApi = bridge;
      render(<App />);

      await waitFor(() => {
        expect(screen.getByTestId('home-save-manager-btn')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByTestId('home-save-manager-btn'));
      expect(screen.getByTestId('save-manager-modal')).toBeInTheDocument();

      // 1. Export existing save as ZIP
      fireEvent.click(screen.getByTestId(`save-export-zip-btn-${existingId}`));
      await waitFor(() => {
        expect(createObjectUrlMock).toHaveBeenCalledTimes(1);
      });

      // 2. Import a valid v3/v4 ZIP as a new save profile
      const { createZipArchive } = await import('../../src/core/persistence/ZipArchive');
      const enc = new TextEncoder();
      const importedZipBytes = createZipArchive([
        { path: 'files/src/main.c', data: enc.encode('int main(void) { return 88; }\n') },
        {
          path: '.chargecraft/save.json',
          data: enc.encode(
            JSON.stringify({
              schemaVersion: 4,
              id: 'external-save',
              name: '가져온 캠페인',
              createdAt: '2026-12-01T00:00:00.000Z',
              updatedAt: '2026-12-01T00:00:00.000Z',
              activeStageId: '1-3',
              stageProgress: { '1-1': { status: 'cleared', verifiedScenarioRev: 1 } },
              milestoneSnapshots: {},
              workbenchLayout: { ...existing.layout, activeStageId: '1-3' },
              domains: {
                firmware: {
                  schemaVersion: 1,
                  fileMeta: { 'src/main.c': { mtimeSeq: 1 } },
                },
              },
            }),
          ),
        },
      ]);

      const validFile = new File([new Uint8Array(importedZipBytes)], 'imported.zip', {
        type: 'application/zip',
      });
      Object.defineProperty(validFile, 'arrayBuffer', {
        value: async () =>
          importedZipBytes.buffer.slice(
            importedZipBytes.byteOffset,
            importedZipBytes.byteOffset + importedZipBytes.byteLength,
          ),
      });

      const importInput = screen.getByTestId('save-import-zip-input') as HTMLInputElement;
      fireEvent.change(importInput, { target: { files: [validFile] } });

      await waitFor(() => {
        expect(screen.getByTestId('save-manager-list')).toHaveTextContent('가져온 캠페인');
      });

      // 3. Reject future_version ZIP cleanly
      const futureBytes = createZipArchive([
        { path: 'files/src/main.c', data: enc.encode('int main(void) { return 0; }\n') },
        {
          path: '.chargecraft/save.json',
          data: enc.encode(JSON.stringify({ schemaVersion: 99, id: 'future', name: 'Future' })),
        },
      ]);
      const futureFile = new File([new Uint8Array(futureBytes)], 'future.zip', {
        type: 'application/zip',
      });
      Object.defineProperty(futureFile, 'arrayBuffer', {
        value: async () =>
          futureBytes.buffer.slice(
            futureBytes.byteOffset,
            futureBytes.byteOffset + futureBytes.byteLength,
          ),
      });

      fireEvent.change(importInput, { target: { files: [futureFile] } });

      await waitFor(() => {
        expect(screen.getByTestId('save-manager-error')).toBeInTheDocument();
      });
      expect(screen.getByTestId('save-manager-list')).not.toHaveTextContent('Future');
    } finally {
      Object.defineProperty(URL, 'createObjectURL', {
        value: originalCreateObjectUrl,
        configurable: true,
      });
      Object.defineProperty(URL, 'revokeObjectURL', {
        value: originalRevokeObjectUrl,
        configurable: true,
      });
    }
  });

  it('derives CERT_LABEL_BY_ID and formatCertLabel from the single catalog cert metadata', () => {
    const metas = getCertStageMetas();
    expect(metas).toHaveLength(8);
    for (const meta of metas) {
      expect(CERT_LABEL_BY_ID[meta.id]).toBe(meta.label);
      expect(formatCertLabel(meta.id)).toBe(meta.label);
      expect(formatCertLabel(meta.id.toUpperCase())).toBe(meta.label);
    }
    expect(formatCertLabel(undefined)).toBeUndefined();
    expect(formatCertLabel('unknown-cert')).toBe('unknown-cert');
  });
});
