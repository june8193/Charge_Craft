// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ModalDialog } from '../../src/renderer/workbench/ModalDialog';

function restoreDialogPrototype(
  origShowModal: PropertyDescriptor | undefined,
  origClose: PropertyDescriptor | undefined,
  origClosedBy: PropertyDescriptor | undefined,
) {
  if (origShowModal) {
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', origShowModal);
  } else {
    delete (HTMLDialogElement.prototype as unknown as Record<string, unknown>).showModal;
  }
  if (origClose) {
    Object.defineProperty(HTMLDialogElement.prototype, 'close', origClose);
  } else {
    delete (HTMLDialogElement.prototype as unknown as Record<string, unknown>).close;
  }
  if (origClosedBy) {
    Object.defineProperty(HTMLDialogElement.prototype, 'closedBy', origClosedBy);
  } else {
    delete (HTMLDialogElement.prototype as unknown as Record<string, unknown>).closedBy;
  }
}

describe('ModalDialog', () => {
  const origShowModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
  const origClose = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'close');
  const origClosedBy = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'closedBy');

  afterEach(() => {
    restoreDialogPrototype(origShowModal, origClose, origClosedBy);
  });

  it('renders native <dialog> without redundant role/aria-modal, links aria-labelledby, and returns null when closed', () => {
    const { rerender } = render(
      <ModalDialog
        isOpen={false}
        onClose={vi.fn()}
        ariaLabelledBy="test-dialog-title"
        dataTestId="test-dialog"
      >
        <h1 id="test-dialog-title">테스트 제목</h1>
      </ModalDialog>,
    );
    expect(screen.queryByTestId('test-dialog')).not.toBeInTheDocument();

    rerender(
      <ModalDialog
        isOpen={true}
        onClose={vi.fn()}
        ariaLabelledBy="test-dialog-title"
        dataTestId="test-dialog"
      >
        <h1 id="test-dialog-title">테스트 제목</h1>
      </ModalDialog>,
    );

    const dialog = screen.getByTestId('test-dialog');
    expect(dialog.tagName).toBe('DIALOG');
    expect(dialog).not.toHaveAttribute('role');
    expect(dialog).not.toHaveAttribute('aria-modal');
    expect(dialog).toHaveAttribute('aria-labelledby', 'test-dialog-title');
    expect(dialog).toHaveAttribute('open');
  });

  it('calls native showModal() and close() when supported and resets returnValue on close event', () => {
    const showModalSpy = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    const closeSpy = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    });
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      writable: true,
      value: showModalSpy,
    });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', {
      configurable: true,
      writable: true,
      value: closeSpy,
    });

    const onClose = vi.fn();
    const { rerender } = render(
      <ModalDialog
        isOpen={true}
        onClose={onClose}
        ariaLabelledBy="test-dialog-title"
        dataTestId="test-dialog"
      >
        <h1 id="test-dialog-title">테스트 제목</h1>
      </ModalDialog>,
    );

    const dialog = screen.getByTestId('test-dialog') as HTMLDialogElement;
    expect(showModalSpy).toHaveBeenCalledTimes(1);

    // Simulate native close event with stale returnValue
    dialog.returnValue = 'stale';
    fireEvent(dialog, new Event('close'));
    expect(dialog.returnValue).toBe('');
    expect(onClose).toHaveBeenCalledTimes(1);

    // Closing via prop invokes native close() during cleanup without double-calling onClose
    rerender(
      <ModalDialog
        isOpen={false}
        onClose={onClose}
        ariaLabelledBy="test-dialog-title"
        dataTestId="test-dialog"
      >
        <h1 id="test-dialog-title">테스트 제목</h1>
      </ModalDialog>,
    );
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not attach global window keydown Escape listeners and handles native cancel events', () => {
    const windowAddSpy = vi.spyOn(window, 'addEventListener');
    const onClose = vi.fn();

    render(
      <ModalDialog
        isOpen={true}
        onClose={onClose}
        ariaLabelledBy="test-dialog-title"
        dataTestId="test-dialog"
      >
        <h1 id="test-dialog-title">테스트 제목</h1>
      </ModalDialog>,
    );

    expect(windowAddSpy.mock.calls.some(([type]) => type === 'keydown')).toBe(false);
    windowAddSpy.mockRestore();

    const dialog = screen.getByTestId('test-dialog');
    const cancelEvent = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancelEvent);
    expect(cancelEvent.defaultPrevented).toBe(false);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('supports onCancel interception to keep the dialog open', () => {
    const onClose = vi.fn();
    const onCancel = vi.fn(() => false);

    render(
      <ModalDialog
        isOpen={true}
        onClose={onClose}
        onCancel={onCancel}
        ariaLabelledBy="test-dialog-title"
        dataTestId="test-dialog"
      >
        <h1 id="test-dialog-title">테스트 제목</h1>
      </ModalDialog>,
    );

    const dialog = screen.getByTestId('test-dialog');
    const intercepted = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(intercepted);
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(intercepted.defaultPrevented).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('sets closedby="any" and provides coordinate-based light-dismiss fallback when closedBy is missing', () => {
    delete (HTMLDialogElement.prototype as unknown as Record<string, unknown>).closedBy;
    const onClose = vi.fn();

    render(
      <ModalDialog
        isOpen={true}
        onClose={onClose}
        closedBy="any"
        ariaLabelledBy="test-dialog-title"
        dataTestId="test-dialog"
      >
        <h1 id="test-dialog-title">테스트 제목</h1>
        <button type="button" data-testid="inner-btn">
          내부 버튼
        </button>
      </ModalDialog>,
    );

    const dialog = screen.getByTestId('test-dialog');
    expect(dialog).toHaveAttribute('closedby', 'any');

    dialog.getBoundingClientRect = () => new DOMRect(100, 100, 400, 300);

    // Click inside child does not close
    fireEvent.click(screen.getByTestId('inner-btn'), { clientX: 200, clientY: 200 });
    expect(onClose).not.toHaveBeenCalled();

    // Click inside dialog padding/box does not close
    fireEvent.click(dialog, { clientX: 120, clientY: 120 });
    expect(onClose).not.toHaveBeenCalled();

    // Click outside dialog bounds closes via fallback
    fireEvent.click(dialog, { clientX: 600, clientY: 500 });
    expect(onClose).toHaveBeenCalledTimes(1);

    // Repeated outside click also closes (no sticky suppression state)
    fireEvent.click(dialog, { clientX: 50, clientY: 50 });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('closes safely without leaking double onClose when native close runs after parent state toggle', () => {
    const showModalSpy = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    const closeSpy = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    });
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      writable: true,
      value: showModalSpy,
    });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', {
      configurable: true,
      writable: true,
      value: closeSpy,
    });

    const onCloseSpy = vi.fn();
    function Wrapper() {
      const [open, setOpen] = useState(true);
      return (
        <ModalDialog
          isOpen={open}
          onClose={() => {
            onCloseSpy();
            setOpen(false);
          }}
          ariaLabelledBy="w-title"
          dataTestId="w-dialog"
        >
          <h1 id="w-title">Wrapper</h1>
          <button
            type="button"
            data-testid="w-close-btn"
            onClick={() => {
              onCloseSpy();
              setOpen(false);
            }}
          >
            Close
          </button>
        </ModalDialog>
      );
    }

    render(<Wrapper />);
    fireEvent.click(screen.getByTestId('w-close-btn'));
    expect(onCloseSpy).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('w-dialog')).not.toBeInTheDocument();
  });
});
