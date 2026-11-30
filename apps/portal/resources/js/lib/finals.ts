import { apiError } from '@/lib/concepts';

/** Story 6.11: plain sentences for the codes POST /api/projects/{id}/finals returns (FINAL_ZIP_NOT_AVAILABLE, FINAL_DOWNLOAD_CONFLICT, UNAUTHORIZED). */
export function finalsError(payload: unknown, fallback: string): string {
    const code = (payload as { error?: { code?: string } } | null)?.error?.code;
    switch (code) {
        case 'FINAL_ZIP_NOT_AVAILABLE':
            return 'Your final files aren’t available to download yet. Refresh the page, or message your designer if this continues.';
        case 'FINAL_DOWNLOAD_CONFLICT':
            return 'Your project changed while we prepared the download. Refresh the page and try again.';
        case 'UNAUTHORIZED':
            return 'You’ve been signed out. Sign in again to download your files.';
        default:
            return apiError(payload, fallback);
    }
}
