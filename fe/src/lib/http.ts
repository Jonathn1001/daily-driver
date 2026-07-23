import axios from 'axios';

/**
 * Extract a human-readable message from an API error, falling back to a
 * caller-supplied default when the shape is unknown.
 */
export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const message = (error.response?.data as { message?: unknown } | undefined)
      ?.message;
    if (typeof message === 'string') return message;
  }
  return fallback;
}
