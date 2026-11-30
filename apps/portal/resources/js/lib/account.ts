import { PASSWORD_MAX_BYTES, validateNewPassword, type Errors } from '@/lib/auth';
import { apiError } from '@/lib/concepts';

/** Story 6.12: the settings and invoices helpers, ported from apps/web settings/page.tsx and settings/invoices/page.tsx. */
export type Invoice = {
    id: string;
    projectName: string;
    amountCents: number;
    currency: string;
    date: string;
    status: string;
    invoicePdfUrl: string | null;
    hostedInvoiceUrl: string | null;
    receiptUrl: string | null;
    downloadUrl: string | null;
    documentType: 'invoice' | 'receipt' | 'none';
};

function isPdfUrl(url: string): boolean {
    try {
        return new URL(url).pathname.toLowerCase().endsWith('.pdf');
    } catch {
        return url.toLowerCase().includes('.pdf');
    }
}

/** Next's `getInvoiceAction`: the PDF first, then the hosted invoice, then the receipt; none means "Unavailable". */
export function invoiceAction(inv: Invoice): { href: string; label: 'Download PDF' | 'View invoice' | 'View receipt' } | null {
    if (inv.invoicePdfUrl) return { href: inv.invoicePdfUrl, label: 'Download PDF' };
    if (inv.hostedInvoiceUrl) return { href: inv.hostedInvoiceUrl, label: isPdfUrl(inv.hostedInvoiceUrl) ? 'Download PDF' : 'View invoice' };
    if (inv.receiptUrl) return { href: inv.receiptUrl, label: 'View receipt' };
    return null;
}

export function validatePasswordChange(current: string, next: string, confirm: string): Errors<'current' | 'password' | 'confirm'> {
    const errors: Errors<'current' | 'password' | 'confirm'> = {};
    if (current.trim().length === 0) errors.current = 'Enter your current password.';
    const weak = validateNewPassword(next);
    if (weak) errors.password = weak;
    else if (current && next === current) errors.password = 'Choose a password different from your current one.';
    if (confirm.trim().length === 0) errors.confirm = 'Confirm your password.';
    else if (next !== confirm) errors.confirm = 'Passwords do not match.';
    return errors;
}

export { PASSWORD_MAX_BYTES };

function code(payload: unknown): string | undefined {
    return (payload as { error?: { code?: string } } | null)?.error?.code;
}

/** PUT /api/profile errors: the field they name, and a plain sentence. */
export function profileError(payload: unknown): { field: 'firstName' | 'lastName' | null; message: string } {
    switch (code(payload)) {
        case 'INVALID_FIRST_NAME':
            return { field: 'firstName', message: 'Enter your first name as text.' };
        case 'INVALID_LAST_NAME':
            return { field: 'lastName', message: 'Enter your last name as text.' };
        case 'UNAUTHORIZED':
            return { field: null, message: 'You’ve been signed out. Sign in again to save your details.' };
        default:
            return { field: null, message: apiError(payload, 'We couldn’t save your details. Please try again.') };
    }
}

/** POST /api/auth/password errors (the auth routes return a code only). */
export function passwordError(status: number, payload: unknown): { field: 'current' | null; message: string } {
    switch (code(payload)) {
        case 'CURRENT_PASSWORD_INVALID':
            return { field: 'current', message: 'Current password is incorrect.' };
        case 'INVALID_PASSWORD_CHANGE':
            return { field: null, message: 'Check both passwords and try again.' };
        case 'RATE_LIMITED':
            return { field: null, message: 'Too many attempts. Wait a few minutes and try again.' };
        case 'UNAUTHORIZED':
            return { field: null, message: 'You’ve been signed out. Sign in again to change your password.' };
        default:
            return { field: null, message: status >= 500 ? 'We couldn’t update your password. Please try again.' : 'We couldn’t update your password. Check your details and try again.' };
    }
}
