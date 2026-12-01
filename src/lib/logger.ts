import "server-only";

/**
 * The one place server code reports a failure it has chosen not to throw (a
 * background write that must not break the request, for example). Vercel keeps
 * what is written to the error stream as the function's logs, so this is what
 * makes such a failure visible. Keeping it in one function means the destination
 * can change (an error tracker, say) without touching every caller.
 */
export function reportError(scope: string, error?: unknown, detail?: Record<string, unknown>): void {
  console.error(scope, ...(detail ? [detail] : []), ...(error === undefined ? [] : [error]));
}
