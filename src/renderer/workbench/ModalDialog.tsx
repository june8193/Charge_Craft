import { useLayoutEffect, useRef, type ReactNode } from 'react';

export interface ModalDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** Intercept native cancel (Esc) event. Return false or call preventDefault() to stay open. */
  onCancel?: (event: Event) => boolean | void;
  /** 'any' enables backdrop light-dismiss + Esc; 'closerequest' (default) is Esc only. */
  closedBy?: 'any' | 'closerequest';
  ariaLabelledBy: string;
  className?: string;
  dataTestId?: string;
  children: ReactNode;
}

function supportsNativeModal(): boolean {
  return (
    typeof HTMLDialogElement !== 'undefined' &&
    typeof HTMLDialogElement.prototype.showModal === 'function'
  );
}

function supportsNativeClosedBy(): boolean {
  return typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype;
}

function isPointOutsideDialog(clientX: number, clientY: number, dialog: HTMLDialogElement): boolean {
  const rect = dialog.getBoundingClientRect();
  return clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom;
}

/**
 * Sets the HTML `autofocus` attribute directly on a DOM node so native
 * `HTMLDialogElement.showModal()` places initial focus on the intended control.
 */
export function autofocusAttrRef(element: HTMLElement | null): void {
  if (element) {
    element.setAttribute('autofocus', '');
  }
}

/**
 * Native `<dialog>` modal shell using Top Layer, inert backdrop, focus trap, Esc dismissal,
 * and automatic focus restoration in Chromium 134+, with minimal jsdom/fallback handling.
 */
export function ModalDialog({
  isOpen,
  onClose,
  onCancel,
  closedBy = 'closerequest',
  ariaLabelledBy,
  className,
  dataTestId,
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const onCloseRef = useRef(onClose);
  const onCancelRef = useRef(onCancel);

  onCloseRef.current = onClose;
  onCancelRef.current = onCancel;

  useLayoutEffect(() => {
    if (!isOpen) {
      return;
    }
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    let closingFromCleanup = false;
    const hasNativeModal = supportsNativeModal();

    if (hasNativeModal) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (!dialog.hasAttribute('open')) {
      dialog.setAttribute('open', '');
    }

    const handleCancel = (event: Event) => {
      if (onCancelRef.current) {
        const result = onCancelRef.current(event);
        if (result === false) {
          event.preventDefault();
          return;
        }
      }
      if (!hasNativeModal && !event.defaultPrevented) {
        onCloseRef.current();
      }
    };

    const handleClose = () => {
      if (dialog.returnValue) {
        dialog.returnValue = '';
      }
      if (closingFromCleanup) {
        return;
      }
      onCloseRef.current();
    };

    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', handleClose);

    // Minimal click-outside fallback when native `closedby` is unavailable (e.g. jsdom).
    let removeLightDismiss: (() => void) | undefined;
    if (closedBy === 'any' && !supportsNativeClosedBy()) {
      const handleClick = (event: MouseEvent) => {
        if (event.target !== dialog) {
          return;
        }
        if (isPointOutsideDialog(event.clientX, event.clientY, dialog)) {
          if (hasNativeModal && dialog.open) {
            dialog.close();
          } else {
            onCloseRef.current();
          }
        }
      };
      dialog.addEventListener('click', handleClick);
      removeLightDismiss = () => dialog.removeEventListener('click', handleClick);
    }

    return () => {
      closingFromCleanup = true;
      removeLightDismiss?.();
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('close', handleClose);
      if (hasNativeModal && typeof dialog.close === 'function' && dialog.open) {
        dialog.close();
      }
    };
  }, [isOpen, closedBy]);

  if (!isOpen) {
    return null;
  }

  return (
    <dialog
      ref={dialogRef}
      className={className}
      aria-labelledby={ariaLabelledBy}
      data-testid={dataTestId}
      {...(closedBy !== 'closerequest' ? { closedby: closedBy } : {})}
    >
      {children}
    </dialog>
  );
}
