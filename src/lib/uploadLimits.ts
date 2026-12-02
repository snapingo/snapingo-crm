// Vercel refuses a request over 4.5 MB, and a Server Action's body is capped at
// 4 MB (next.config.ts), so these stay under both. Shared with the browser, which
// checks first: an oversized request fails before our own error message can run.
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const MAX_DOCUMENT_BYTES = 3.5 * 1024 * 1024;
export const MAX_PROOF_BYTES = 3 * 1024 * 1024;

export const megabytes = (bytes: number) => `${bytes / 1024 / 1024} MB`;
