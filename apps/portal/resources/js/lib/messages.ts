import { apiError } from '@/lib/concepts';

export const MESSAGE_MAX = 2000;

/** Story 6.10: plain sentences for the codes MessageController returns (INVALID_MESSAGE_BODY, PROJECT_NOT_FOUND, UNAUTHORIZED, RATE_LIMITED). */
export function messageError(payload: unknown, fallback: string): string {
    const code = (payload as { error?: { code?: string } } | null)?.error?.code;
    switch (code) {
        case 'INVALID_MESSAGE_BODY':
            return `A message needs 1 to ${MESSAGE_MAX} characters.`;
        case 'PROJECT_NOT_FOUND':
            return 'We can’t find this project any more. Go back to your projects and open it again.';
        case 'UNAUTHORIZED':
            return 'You’ve been signed out. Sign in again; your message is still here.';
        case 'RATE_LIMITED':
            return 'You’re sending messages too fast. Wait a moment and try again.';
        default:
            return apiError(payload, fallback);
    }
}
