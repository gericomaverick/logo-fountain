import { Button as HeroButton } from '@heroui/react';
import { useId, type ComponentPropsWithRef, type MouseEvent, type ReactNode } from 'react';

import { cx, describedBy } from '@/lib/ui';

/**
 * UX §11 Button: primary · secondary · ghost · danger; sm / md; loading; disabled-with-reason.
 * - One primary per view (§5 Frontend rule). Verb-first labels that name the outcome (§12).
 * - md is 44 px tall; sm is 32 px with a pointer, 44 px on touch (§13 targets).
 * - Loading keeps a label (`loadingLabel`, e.g. "Sending…"), sets aria-busy and ignores presses,
 *   but stays focusable so focus isn't lost mid-action.
 * - There is no bare `disabled`: a disabled button always says why (§12), so `disabledReason`
 *   renders helper text under it, linked with aria-describedby. It stays focusable (aria-disabled)
 *   so keyboard and screen-reader users can reach the reason.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md';

type Props = Omit<ComponentPropsWithRef<'button'>, 'className' | 'disabled' | 'style'> & {
    variant?: ButtonVariant;
    size?: ButtonSize;
    loading?: boolean;
    /** The label while loading, e.g. "Sending…". Defaults to the normal label. */
    loadingLabel?: ReactNode;
    /** Disables the button and shows this reason under it. */
    disabledReason?: string | null | undefined;
    /** A leading Lucide icon (decorative; the label names the action). */
    icon?: ReactNode;
    /** `full` always; `phone` full width below `sm` (dialog and footer actions, §12). */
    width?: 'auto' | 'full' | 'phone';
};

/** Our four variants onto HeroUI's (the colours come from HeroUI's variables, mapped to our tokens in app.css). */
const VARIANT: Record<ButtonVariant, 'primary' | 'outline' | 'ghost' | 'danger'> = {
    primary: 'primary',
    secondary: 'outline',
    ghost: 'ghost',
    danger: 'danger',
};

const SIZE: Record<ButtonSize, string> = {
    sm: 'min-h-8 pointer-coarse:min-h-11',
    md: 'min-h-11 px-5',
};

const WIDTH = { auto: '', full: 'w-full', phone: 'w-full sm:w-auto' } as const;

export function Button({
    variant = 'secondary',
    size = 'md',
    loading = false,
    loadingLabel,
    disabledReason,
    icon,
    width = 'auto',
    type = 'button',
    children,
    onClick,
    'aria-describedby': ariaDescribedBy,
    ...rest
}: Props) {
    const reasonId = useId();
    const disabled = Boolean(disabledReason);
    const inert = disabled || loading;

    const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
        // aria-disabled doesn't stop clicks or form submission by itself.
        if (inert) {
            event.preventDefault();
            return;
        }
        onClick?.(event);
    };

    // Never HeroUI's isDisabled (it drops focus): aria-disabled keeps the button reachable (AGENTS.md).
    // React Aria filters aria-busy and aria-disabled out of the DOM props, so the native <button>
    // is rendered here (`render`) with them added back. onClick stays with React Aria's press
    // handling, which also calls it for Enter and Space.
    const button = (
        <HeroButton
            {...(rest as object)}
            type={type}
            onClick={handleClick as never}
            aria-describedby={describedBy(ariaDescribedBy, disabled && reasonId)}
            render={(dom) => <button {...dom} aria-disabled={inert || undefined} aria-busy={loading || undefined} />}
            data-variant={variant}
            variant={VARIANT[variant]}
            size={size === 'sm' ? 'sm' : 'md'}
            className={cx(SIZE[size], WIDTH[width], disabled && 'cursor-not-allowed opacity-60', loading && 'cursor-progress')}
        >
            {icon}
            {loading && loadingLabel ? loadingLabel : children}
        </HeroButton>
    );

    if (!disabled) return button;
    return (
        <span className={cx('inline-flex flex-col items-start gap-1', WIDTH[width])}>
            {button}
            <span id={reasonId} className="text-sm text-fg-3">
                {disabledReason}
            </span>
        </span>
    );
}
