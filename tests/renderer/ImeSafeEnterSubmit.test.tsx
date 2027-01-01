// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ExplorerSidebar } from '../../src/renderer/workbench/ExplorerSidebar';
import { HomeScreen } from '../../src/renderer/workbench/HomeScreen';
import { SaveManagerModal } from '../../src/renderer/workbench/SaveManagerModal';

function renderExplorer(overrides: Partial<Parameters<typeof ExplorerSidebar>[0]> = {}) {
  const props: Parameters<typeof ExplorerSidebar>[0] = {
    filePaths: ['src/main.c', 'src/helper.c', 'docs/memo.md'],
    emptyFolders: ['src/utils'],
    activeFilePath: 'src/main.c',
    onSelectFile: vi.fn(),
    onCreateFile: vi.fn(() => null),
    onCreateFolder: vi.fn((rawInput, targetFolder) => ({
      ok: true as const,
      path: `${targetFolder}/${rawInput}`,
    })),
    onRenameFile: vi.fn(() => null),
    onDeleteFile: vi.fn(),
    onRenameFolder: vi.fn((oldFolderPath, newFolderName) => ({
      ok: true as const,
      newFolderPath: `${oldFolderPath.slice(0, oldFolderPath.lastIndexOf('/'))}/${newFolderName}`,
    })),
    onDeleteFolder: vi.fn(() => ({ ok: true as const })),
    ...overrides,
  };
  const view = render(<ExplorerSidebar {...props} />);
  return { ...view, props };
}

describe('IME-safe Enter submit — ExplorerSidebar', () => {
  afterEach(() => {
    cleanup();
  });

  it('ignores Enter during IME composition (isComposing or keyCode 229) when creating a file, and submits via normal Enter or submit button', () => {
    const { props } = renderExplorer();

    fireEvent.click(screen.getByTestId('explorer-new-file-btn'));
    const input = screen.getByLabelText('New file path') as HTMLInputElement;
    const form = input.closest('form');
    expect(form).not.toBeNull();
    expect(input.id).not.toBe('');
    expect(document.querySelector(`label[for="${input.id}"]`)).not.toBeNull();

    const submitBtn = screen.getByRole('button', { name: 'Add' });
    expect(submitBtn).toHaveAttribute('type', 'submit');

    fireEvent.change(input, { target: { value: '한글파일.c' } });

    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(props.onCreateFile).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 });
    expect(props.onCreateFile).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: 'Enter', isComposing: false, keyCode: 13 });
    expect(props.onCreateFile).toHaveBeenCalledTimes(1);
    expect(props.onCreateFile).toHaveBeenCalledWith('src/한글파일.c');

    // Also verify explicit submit button commits
    fireEvent.click(screen.getByTestId('explorer-new-file-btn'));
    const input2 = screen.getByLabelText('New file path') as HTMLInputElement;
    fireEvent.change(input2, { target: { value: 'driver.c' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(props.onCreateFile).toHaveBeenCalledTimes(2);
    expect(props.onCreateFile).toHaveBeenCalledWith('src/driver.c');
  });

  it('ignores Enter during IME composition when renaming a file and submits via normal Enter or submit button', () => {
    const { props } = renderExplorer();

    fireEvent.contextMenu(screen.getByTestId('explorer-file-src/helper.c'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Rename' }));

    const input = screen.getByLabelText('Rename file path') as HTMLInputElement;
    expect(input.closest('form')).not.toBeNull();
    expect(document.querySelector(`label[for="${input.id}"]`)).not.toBeNull();
    expect(screen.getByRole('button', { name: 'OK' })).toHaveAttribute('type', 'submit');

    fireEvent.change(input, { target: { value: '보조파일.c' } });

    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(props.onRenameFile).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 });
    expect(props.onRenameFile).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: 'Enter', isComposing: false, keyCode: 13 });
    expect(props.onRenameFile).toHaveBeenCalledTimes(1);
    expect(props.onRenameFile).toHaveBeenCalledWith('src/helper.c', 'src/보조파일.c');

    // Also verify explicit submit button commits
    fireEvent.contextMenu(screen.getByTestId('explorer-file-src/helper.c'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Rename' }));
    const input2 = screen.getByLabelText('Rename file path') as HTMLInputElement;
    fireEvent.change(input2, { target: { value: 'helper_renamed.c' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(props.onRenameFile).toHaveBeenCalledTimes(2);
    expect(props.onRenameFile).toHaveBeenCalledWith('src/helper.c', 'src/helper_renamed.c');

    // Also verify Escape cancels rename
    fireEvent.contextMenu(screen.getByTestId('explorer-file-src/helper.c'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Rename' }));
    const input3 = screen.getByLabelText('Rename file path') as HTMLInputElement;
    fireEvent.keyDown(input3, { key: 'Escape' });
    expect(screen.queryByLabelText('Rename file path')).not.toBeInTheDocument();
  });
});

describe('IME-safe Enter submit — HomeScreen', () => {
  afterEach(() => {
    cleanup();
  });

  it('ignores Enter during IME composition (isComposing or keyCode 229) in new save modal, and submits via normal Enter or submit button', () => {
    const onNewGame = vi.fn();
    render(
      <HomeScreen
        summary={{
          hasSavedWorkspace: true,
          saveId: 'save-1',
          saveName: '기존 세이브',
          activeStageId: '1-1',
          activeStageTitle: 'GPIO',
          clearedCount: 1,
          totalCount: 10,
        }}
        existingSaveNames={['기존 세이브']}
        onContinue={vi.fn()}
        onNewGame={onNewGame}
        onQuit={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByTestId('home-new-game-btn'));
    const input = screen.getByLabelText('세이브 이름') as HTMLInputElement;
    expect(input).toHaveAttribute('data-testid', 'home-new-save-name-input');
    expect(input.closest('form')).not.toBeNull();
    expect(input.id).not.toBe('');
    expect(document.querySelector(`label[for="${input.id}"]`)).not.toBeNull();
    expect(screen.getByTestId('home-new-save-cancel-btn')).toHaveAttribute('type', 'button');
    expect(screen.getByTestId('home-new-save-confirm-btn')).toHaveAttribute('type', 'submit');

    fireEvent.change(input, { target: { value: '한글 세이브' } });

    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(onNewGame).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 });
    expect(onNewGame).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: 'Enter', isComposing: false, keyCode: 13 });
    expect(onNewGame).toHaveBeenCalledTimes(1);
    expect(onNewGame).toHaveBeenCalledWith('한글 세이브');

    // Also verify explicit submit button commits
    fireEvent.click(screen.getByTestId('home-new-game-btn'));
    const input2 = screen.getByLabelText('세이브 이름') as HTMLInputElement;
    fireEvent.change(input2, { target: { value: '두번째 세이브' } });
    fireEvent.click(screen.getByTestId('home-new-save-confirm-btn'));
    expect(onNewGame).toHaveBeenCalledTimes(2);
    expect(onNewGame).toHaveBeenCalledWith('두번째 세이브');
  });
});

describe('IME-safe Enter submit — SaveManagerModal', () => {
  afterEach(() => {
    cleanup();
  });

  it('ignores Enter during IME composition (isComposing or keyCode 229) when renaming a save, and submits via normal Enter or submit button', async () => {
    const onRenameSave = vi.fn().mockResolvedValue(undefined);
    render(
      <SaveManagerModal
        isOpen
        saves={[
          {
            id: 'save-a',
            name: '알파 세이브',
            status: 'ok',
            activeStageId: '1-1',
            clearedCount: 1,
            isActive: true,
          },
        ]}
        lastActiveSaveId="save-a"
        totalStageCount={10}
        formatCertLabel={() => undefined}
        onClose={vi.fn()}
        onLoadSave={vi.fn()}
        onRenameSave={onRenameSave}
        onDuplicateSave={vi.fn()}
        onDeleteSave={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByTestId('save-rename-btn-save-a'));
    const input = screen.getByTestId('save-rename-input-save-a') as HTMLInputElement;
    expect(input.closest('form')).not.toBeNull();
    expect(input.id).not.toBe('');
    expect(document.querySelector(`label[for="${input.id}"]`)).not.toBeNull();
    expect(screen.getByTestId('save-rename-confirm-btn-save-a')).toHaveAttribute('type', 'submit');
    expect(screen.getByTestId('save-rename-cancel-btn-save-a')).toHaveAttribute('type', 'button');

    fireEvent.change(input, { target: { value: '변경된 이름' } });

    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(onRenameSave).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 });
    expect(onRenameSave).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: 'Enter', isComposing: false, keyCode: 13 });
    expect(onRenameSave).toHaveBeenCalledTimes(1);
    expect(onRenameSave).toHaveBeenCalledWith('save-a', '변경된 이름');

    // Also verify explicit submit button commits
    await screen.findByTestId('save-rename-btn-save-a');
    fireEvent.click(screen.getByTestId('save-rename-btn-save-a'));
    const input2 = screen.getByTestId('save-rename-input-save-a') as HTMLInputElement;
    fireEvent.change(input2, { target: { value: '최종 이름' } });
    fireEvent.click(screen.getByTestId('save-rename-confirm-btn-save-a'));
    await screen.findByTestId('save-rename-btn-save-a');
    expect(onRenameSave).toHaveBeenCalledTimes(2);
    expect(onRenameSave).toHaveBeenCalledWith('save-a', '최종 이름');
  });
});
