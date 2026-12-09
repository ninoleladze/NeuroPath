import { HttpErrorResponse } from '@angular/common/http';

/** Turns an API error (ProblemDetails / ValidationProblemDetails) into a readable message. */
export function errorMessage(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) {
    return error instanceof Error ? error.message : 'Something went wrong.';
  }
  if (error.status === 0) {
    return 'Cannot reach the server. The free API instance may be waking up — try again in a minute.';
  }
  if (error.status === 429) return 'Too many requests. Please wait a moment and try again.';

  const body = error.error as { title?: string; detail?: string; errors?: Record<string, string[]> } | null;
  if (body?.errors) {
    const messages = Object.values(body.errors).flat();
    if (messages.length) return messages.join(' ');
  }
  return body?.detail || body?.title || `Request failed (${error.status}).`;
}
