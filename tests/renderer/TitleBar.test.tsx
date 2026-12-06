// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TitleBar, type TitleBarMenu } from '../../src/renderer/workbench/TitleBar';

function createTestMenus(overrides?: {
  onQuit?: () => void;
  onDocs?: () => void;
  onCheckUpdate?: () => void;
  checkUpdateDisabled?: boolean;
  onVersion?: () => void;
}): TitleBarMenu[] {
  return [
    {
      id: 'file',
      label: 'File',
      items: [
        {
          kind: 'item',
          id: 'quit',
          label: '종료',
          shortcut: 'Alt+F4',
          onSelect: overrides?.onQuit ?? vi.fn(),
        },
      ],
    },
    {
      id: 'help',
      label: 'Help',
      items: [
        {
          kind: 'item',
          id: 'docs',
          label: 'Docs & Help',
          onSelect: overrides?.onDocs ?? vi.fn(),
        },
        {
          kind: 'item',
          id: 'check-update',
          label: '업데이트 확인…',
          disabled: overrides?.checkUpdateDisabled ?? false,
          onSelect: overrides?.onCheckUpdate ?? vi.fn(),
        },
        { kind: 'separator', id: 'help-sep' },
        {
          kind: 'item',
          id: 'version',
          label: '버전 정보',
          onSelect: overrides?.onVersion ?? vi.fn(),
        },
      ],
    },
  ];
}

describe('TitleBar', () => {
  it('renders centered title without menu triggers when menus prop is omitted', () => {
    render(<TitleBar title="Charge Craft v2.3.0 — src/main.c" />);

    expect(screen.getByTestId('titlebar')).toBeInTheDocument();
    expect(screen.getByTestId('titlebar-title')).toHaveTextContent(
      'Charge Craft v2.3.0 — src/main.c',
    );
    expect(screen.queryByRole('menubar')).not.toBeInTheDocument();
  });

  it('opens dropdown on click, switches on hover when open, and closes on re-click', () => {
    const menus = createTestMenus();
    render(<TitleBar title="Charge Craft v2.3.0" menus={menus} />);

    const fileTrigger = screen.getByTestId('titlebar-menu-file');
    const helpTrigger = screen.getByTestId('titlebar-menu-help');

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    // Hovering while closed does not open menu
    fireEvent.mouseEnter(helpTrigger);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    // Click opens File menu
    fireEvent.click(fileTrigger);
    expect(screen.getByRole('menu')).toBeInTheDocument();
    expect(screen.getByText('종료')).toBeInTheDocument();
    expect(fileTrigger).toHaveAttribute('aria-expanded', 'true');

    // Hovering Help while File is open switches to Help menu
    fireEvent.mouseEnter(helpTrigger);
    expect(screen.getByText('Docs & Help')).toBeInTheDocument();
    expect(screen.queryByText('종료')).not.toBeInTheDocument();
    expect(helpTrigger).toHaveAttribute('aria-expanded', 'true');

    // Re-clicking Help closes menu
    fireEvent.click(helpTrigger);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('invokes onSelect for enabled items, closes menu, and blocks disabled items', () => {
    const onDocs = vi.fn();
    const onCheckUpdate = vi.fn();
    const menus = createTestMenus({
      onDocs,
      onCheckUpdate,
      checkUpdateDisabled: true,
    });

    render(<TitleBar title="Charge Craft v2.3.0" menus={menus} />);

    fireEvent.click(screen.getByTestId('titlebar-menu-help'));
    const disabledItem = screen.getByTestId('titlebar-menuitem-check-update');
    expect(disabledItem).toBeDisabled();

    fireEvent.click(disabledItem);
    expect(onCheckUpdate).not.toHaveBeenCalled();
    expect(screen.getByRole('menu')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('titlebar-menuitem-docs'));
    expect(onDocs).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('closes open menu on outside pointerdown, Escape key, and window blur', () => {
    const menus = createTestMenus();
    render(
      <div>
        <TitleBar title="Charge Craft v2.3.0" menus={menus} />
        <div data-testid="outside">Outside</div>
      </div>,
    );

    // Outside pointerdown
    fireEvent.click(screen.getByTestId('titlebar-menu-file'));
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.pointerDown(screen.getByTestId('outside'));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    // Escape key
    fireEvent.click(screen.getByTestId('titlebar-menu-file'));
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByTestId('titlebar'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    // Window blur
    fireEvent.click(screen.getByTestId('titlebar-menu-help'));
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.blur(window);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('supports keyboard navigation with ArrowLeft, ArrowRight, ArrowDown, ArrowUp, Enter, and Space', () => {
    const onDocs = vi.fn();
    const onVersion = vi.fn();
    const menus = createTestMenus({
      onDocs,
      onVersion,
      checkUpdateDisabled: true,
    });

    render(<TitleBar title="Charge Craft v2.3.0" menus={menus} />);

    const fileTrigger = screen.getByTestId('titlebar-menu-file');
    fileTrigger.focus();

    // Enter on closed trigger opens menu
    fireEvent.keyDown(fileTrigger, { key: 'Enter' });
    expect(screen.getByText('종료')).toBeInTheDocument();

    // ArrowRight switches to Help menu
    fireEvent.keyDown(screen.getByTestId('titlebar'), { key: 'ArrowRight' });
    expect(screen.getByText('Docs & Help')).toBeInTheDocument();

    // ArrowDown skips disabled item & separator, moving from Docs & Help to 버전 정보
    fireEvent.keyDown(screen.getByTestId('titlebar'), { key: 'ArrowDown' });
    expect(screen.getByTestId('titlebar-menuitem-version')).toHaveClass('is-focused');

    // ArrowUp moves back to Docs & Help
    fireEvent.keyDown(screen.getByTestId('titlebar'), { key: 'ArrowUp' });
    expect(screen.getByTestId('titlebar-menuitem-docs')).toHaveClass('is-focused');

    // Space selects highlighted item
    fireEvent.keyDown(screen.getByTestId('titlebar'), { key: ' ' });
    expect(onDocs).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    // Reopen Help, ArrowDown to 버전 정보, Enter selects it
    fireEvent.click(screen.getByTestId('titlebar-menu-help'));
    fireEvent.keyDown(screen.getByTestId('titlebar'), { key: 'ArrowDown' });
    fireEvent.keyDown(screen.getByTestId('titlebar'), { key: 'Enter' });
    expect(onVersion).toHaveBeenCalledTimes(1);

    // ArrowLeft wraps from File to Help
    fireEvent.click(fileTrigger);
    fireEvent.keyDown(screen.getByTestId('titlebar'), { key: 'ArrowLeft' });
    expect(screen.getByText('Docs & Help')).toBeInTheDocument();
  });

  it('adds is-macos class when isMacOS is true', () => {
    render(<TitleBar title="Charge Craft v2.3.0" isMacOS />);
    expect(screen.getByTestId('titlebar')).toHaveClass('is-macos');
  });
});
