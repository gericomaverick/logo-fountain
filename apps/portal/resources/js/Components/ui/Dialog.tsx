import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Modal } from '@heroui/react';
import { X } from 'lucide-react';
import { cloneElement, useEffect, useId, useRef, useState, type MouseEvent, type ReactElement, type ReactNode } from 'react';

import { cx } from '@/lib/ui';

/**
 * UX §11 Dialog★ (HeroUI Modal / React Aria; ADR-022 still names Radix): default · danger. Focus is
 * trapped, Esc and an outside press close it (except while `busy`, i.e. submitting), and focus
 * returns to whatever opened it (the `trigger`, or the element focused when it opened, for dialogs
 * opened from code). If that element has gone (e.g. Approve after approving), focus goes to <main>.
 * Footer actions: primary on the right on desktop, full width with the primary at the bottom on
 * phones (§12); pass them in reading order [secondary, primary] with Button width="phone".
 */
type DialogBaseProps = {
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    /**
     * The element that opens it (e.g. a Button). It's cloned with an added onClick and
     * aria-haspopup="dialog", aria-expanded and aria-controls (what Radix's Trigger used to add).
     */
    trigger?: ReactElement;
    title: ReactNode;
    description?: ReactNode;
    /** While true: Esc, outside presses and the close button don't close it (§11). */
    busy?: boolean;
    children?: ReactNode;
};

type DialogProps = DialogBaseProps & {
    footer?: ReactNode;
    tone?: 'default' | 'danger';
};

/** Shared by Dialog and Sheet: block closing while busy, and return focus on close. */
export function useOverlayBehaviour(busy: boolean, onOpenChange?: (open: boolean) => void) {
    const returnTo = useRef<HTMLElement | null>(null);
    const block = (event: Event) => {
        if (busy) event.preventDefault();
    };
    return {
        root: {
            onOpenChange: (next: boolean) => {
                if (!next && busy) return;
                onOpenChange?.(next);
            },
        },
        content: {
            onOpenAutoFocus: () => {
                // Still the opener at this point; Radix moves focus inside right after.
                const active = document.activeElement;
                returnTo.current = active instanceof HTMLElement && active !== document.body ? active : null;
            },
            onCloseAutoFocus: (event: Event) => {
                // Radix only restores focus to its own Trigger; also cover dialogs opened from code.
                const target = returnTo.current;
                if (target && target.isConnected) {
                    event.preventDefault();
                    target.focus();
                }
            },
            onEscapeKeyDown: block,
            onPointerDownOutside: block,
            onInteractOutside: block,
        },
    };
}

export const overlayClass = 'fixed inset-0 z-50 bg-fg/40 animate-fade-in dark:bg-sunken/80';

export function CloseButton({ busy, className }: { busy: boolean; className?: string }) {
    return (
        <DialogPrimitive.Close
            aria-label="Close"
            aria-disabled={busy || undefined}
            onClick={(e) => {
                if (busy) e.preventDefault();
            }}
            className={cx(
                'inline-flex size-11 items-center justify-center rounded-md text-fg-2 transition-colors hover:bg-sunken hover:text-fg aria-disabled:cursor-not-allowed aria-disabled:text-fg-3',
                className,
            )}
        >
            <X aria-hidden="true" size={20} strokeWidth={1.5} />
        </DialogPrimitive.Close>
    );
}

/**
 * React Aria returns focus to the opener if it's still in the page; otherwise focus falls to <body>.
 * Mounted inside the dialog: after it unmounts and React Aria has had its frame, if focus is on
 * <body>, move it to <main> (made focusable with tabindex=-1 if it isn't), so keyboard users keep
 * their place in the page.
 */
function FocusFallback() {
    useEffect(
        () => () => {
            requestAnimationFrame(() =>
                requestAnimationFrame(() => {
                    const active = document.activeElement;
                    if (active && active !== document.body) return;
                    const main = document.querySelector('main');
                    if (!main) return;
                    if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
                    main.focus({ preventScroll: true });
                }),
            );
        },
        [],
    );
    return null;
}

export function Dialog({ open, onOpenChange, trigger, title, description, busy = false, footer, tone = 'default', children }: DialogProps) {
    const [inner, setInner] = useState(false);
    const descriptionId = useId();
    const dialogId = useId();
    const isOpen = open ?? inner;
    const change = (next: boolean) => {
        if (!next && busy) return;
        setInner(next);
        onOpenChange?.(next);
    };

    return (
        <>
            {trigger
                ? cloneElement(trigger, {
                      'aria-haspopup': 'dialog',
                      'aria-expanded': isOpen,
                      'aria-controls': isOpen ? dialogId : undefined,
                      onClick: (event: MouseEvent<HTMLElement>) => {
                          (trigger.props as { onClick?: (event: MouseEvent<HTMLElement>) => void }).onClick?.(event);
                          change(true);
                      },
                  } as object)
                : null}
            <Modal.Backdrop
                isOpen={isOpen}
                onOpenChange={change}
                isDismissable={!busy}
                isKeyboardDismissDisabled={busy}
            >
                <Modal.Container>
                    <Modal.Dialog
                        id={dialogId}
                        {...(description ? { 'aria-describedby': descriptionId } : {})}
                        render={(dom) => <section {...dom} aria-busy={busy || undefined} />}
                        data-tone={tone}
                        className={cx('flex flex-col gap-6 border', tone === 'danger' ? 'border-danger' : 'border-divider')}
                    >
                        {({ close }) => (
                            <>
                                <FocusFallback />
                                <Modal.Header className="flex items-start justify-between gap-4">
                                    <div className="flex flex-col gap-2">
                                        <Modal.Heading className="text-lg font-semibold text-fg">{title}</Modal.Heading>
                                        {description ? (
                                            <p id={descriptionId} className="text-base text-fg-2">
                                                {description}
                                            </p>
                                        ) : null}
                                    </div>
                                    <button
                                        type="button"
                                        aria-label="Close"
                                        aria-disabled={busy || undefined}
                                        onClick={() => {
                                            if (!busy) close();
                                        }}
                                        className="-mt-2 -mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-md text-fg-2 hover:bg-sunken hover:text-fg aria-disabled:cursor-not-allowed aria-disabled:text-fg-3"
                                    >
                                        <X aria-hidden="true" size={20} strokeWidth={1.5} />
                                    </button>
                                </Modal.Header>
                                {children ? <Modal.Body className="flex flex-col gap-4 text-base text-fg">{children}</Modal.Body> : null}
                                {footer ? <Modal.Footer className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-end">{footer}</Modal.Footer> : null}
                            </>
                        )}
                    </Modal.Dialog>
                </Modal.Container>
            </Modal.Backdrop>
        </>
    );
}
