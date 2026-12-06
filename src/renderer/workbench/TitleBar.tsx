import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';

export type TitleBarMenuItem =
  | {
      kind: 'item';
      id: string;
      label: string;
      disabled?: boolean;
      shortcut?: string;
      onSelect: () => void;
    }
  | {
      kind: 'separator';
      id?: string;
    };

export interface TitleBarMenu {
  id: string;
  label: string;
  items: TitleBarMenuItem[];
}

export interface TitleBarProps {
  title: string;
  menus?: TitleBarMenu[];
  isMacOS?: boolean;
}

function isEnabledMenuItem(item: TitleBarMenuItem | undefined): item is Extract<TitleBarMenuItem, { kind: 'item' }> {
  return Boolean(item && item.kind === 'item' && !item.disabled);
}

function findFirstEnabledIndex(items: TitleBarMenuItem[]): number {
  return items.findIndex((item) => isEnabledMenuItem(item));
}

function findNextEnabledIndex(
  items: TitleBarMenuItem[],
  currentIndex: number,
  direction: 1 | -1,
): number {
  if (items.length === 0) {
    return -1;
  }
  const start = currentIndex < 0 ? (direction === 1 ? -1 : 0) : currentIndex;
  for (let step = 1; step <= items.length; step += 1) {
    const candidate = (start + direction * step + items.length) % items.length;
    if (isEnabledMenuItem(items[candidate])) {
      return candidate;
    }
  }
  return -1;
}

function detectMacOS(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }
  return /mac/i.test(navigator.platform || navigator.userAgent);
}

/**
 * Custom 32px desktop title bar with draggable chrome, optional left dropdown
 * menus (`File`, `Help`), centered title, and full keyboard navigation.
 */
export function TitleBar({ title, menus, isMacOS }: TitleBarProps) {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [focusedItemIndex, setFocusedItemIndex] = useState<number>(-1);
  const rootRef = useRef<HTMLElement | null>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const resolvedMacOS = isMacOS ?? detectMacOS();
  const hasMenus = Boolean(menus && menus.length > 0);
  const activeMenu = menus?.find((menu) => menu.id === openMenuId) ?? null;

  const closeMenu = useCallback(() => {
    setOpenMenuId(null);
    setFocusedItemIndex(-1);
  }, []);

  const openMenu = useCallback((menu: TitleBarMenu) => {
    setOpenMenuId(menu.id);
    setFocusedItemIndex(findFirstEnabledIndex(menu.items));
  }, []);

  useEffect(() => {
    if (!openMenuId) {
      return;
    }
    const handlePointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        closeMenu();
      }
    };
    const handleWindowBlur = () => {
      closeMenu();
    };
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [closeMenu, openMenuId]);

  const handleSelectItem = (item: Extract<TitleBarMenuItem, { kind: 'item' }>) => {
    if (item.disabled) {
      return;
    }
    closeMenu();
    item.onSelect();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!menus || menus.length === 0) {
      return;
    }

    if (!openMenuId) {
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown') {
        const target = event.target as HTMLElement | null;
        const triggerId = target?.getAttribute('data-menu-id');
        const targetMenu = menus.find((m) => m.id === triggerId);
        if (targetMenu) {
          event.preventDefault();
          openMenu(targetMenu);
        }
      }
      return;
    }

    const currentMenuIndex = menus.findIndex((m) => m.id === openMenuId);
    if (currentMenuIndex < 0) {
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      const trigger = triggerRefs.current[openMenuId];
      closeMenu();
      trigger?.focus();
      return;
    }

    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const delta = event.key === 'ArrowRight' ? 1 : -1;
      const nextMenu = menus[(currentMenuIndex + delta + menus.length) % menus.length];
      openMenu(nextMenu);
      triggerRefs.current[nextMenu.id]?.focus();
      return;
    }

    if (!activeMenu) {
      return;
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      const nextIndex = findNextEnabledIndex(activeMenu.items, focusedItemIndex, direction);
      setFocusedItemIndex(nextIndex);
      return;
    }

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const item = activeMenu.items[focusedItemIndex];
      if (isEnabledMenuItem(item)) {
        handleSelectItem(item);
      }
    }
  };

  return (
    <header
      ref={rootRef}
      className={`cc-titlebar ${resolvedMacOS ? 'is-macos' : ''}`}
      data-testid="titlebar"
      onKeyDown={handleKeyDown}
    >
      {hasMenus && menus && (
        <nav className="cc-titlebar-menubar" role="menubar" aria-label="Application Menu">
          {menus.map((menu) => {
            const isOpen = openMenuId === menu.id;
            return (
              <div key={menu.id} className="cc-titlebar-menu-group">
                <button
                  ref={(el) => {
                    triggerRefs.current[menu.id] = el;
                  }}
                  type="button"
                  role="menuitem"
                  data-menu-id={menu.id}
                  data-testid={`titlebar-menu-${menu.id}`}
                  className={`cc-titlebar-menu-trigger ${isOpen ? 'is-open' : ''}`}
                  aria-haspopup="menu"
                  aria-expanded={isOpen}
                  onClick={() => {
                    if (isOpen) {
                      closeMenu();
                    } else {
                      openMenu(menu);
                    }
                  }}
                  onMouseEnter={() => {
                    if (openMenuId && openMenuId !== menu.id) {
                      openMenu(menu);
                    }
                  }}
                >
                  {menu.label}
                </button>
                {isOpen && (
                  <div
                    className="cc-titlebar-dropdown"
                    role="menu"
                    aria-label={menu.label}
                    data-testid={`titlebar-dropdown-${menu.id}`}
                  >
                    {menu.items.map((item, idx) =>
                      item.kind === 'separator' ? (
                        <div
                          key={item.id ?? `sep-${idx}`}
                          className="cc-titlebar-separator"
                          role="separator"
                        />
                      ) : (
                        <button
                          key={item.id}
                          type="button"
                          role="menuitem"
                          data-testid={`titlebar-menuitem-${item.id}`}
                          className={`cc-titlebar-menuitem ${
                            idx === focusedItemIndex ? 'is-focused' : ''
                          } ${item.disabled ? 'is-disabled' : ''}`}
                          disabled={item.disabled}
                          aria-disabled={item.disabled || undefined}
                          onMouseEnter={() => {
                            if (!item.disabled) {
                              setFocusedItemIndex(idx);
                            }
                          }}
                          onClick={() => handleSelectItem(item)}
                        >
                          <span className="cc-titlebar-menuitem-label">{item.label}</span>
                          {item.shortcut && (
                            <span className="cc-titlebar-menuitem-shortcut">{item.shortcut}</span>
                          )}
                        </button>
                      ),
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      )}
      <div className="cc-titlebar-title" data-testid="titlebar-title">
        {title}
      </div>
    </header>
  );
}
