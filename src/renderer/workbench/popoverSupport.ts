export function supportsNativePopover(): boolean {
  return (
    typeof HTMLElement !== 'undefined' &&
    typeof HTMLElement.prototype.showPopover === 'function' &&
    typeof HTMLElement.prototype.hidePopover === 'function'
  );
}

function isPopoverOpen(el: HTMLElement): boolean {
  try {
    return el.matches(':popover-open');
  } catch {
    return false;
  }
}

export function showPopoverOrOpenFallback(el: HTMLElement): void {
  if (supportsNativePopover()) {
    if (!isPopoverOpen(el)) {
      el.showPopover();
    }
  } else if (!el.hasAttribute('open')) {
    el.setAttribute('open', '');
  }
}

export function hidePopoverOrCloseFallback(el: HTMLElement): void {
  if (supportsNativePopover()) {
    if (isPopoverOpen(el)) {
      el.hidePopover();
    }
  } else if (el.hasAttribute('open')) {
    el.removeAttribute('open');
  }
}
