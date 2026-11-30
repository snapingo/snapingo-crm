// Numbers and messages for password links. Kept apart from passwordReset.ts
// because that file uses node:crypto, which the browser cannot import.

/** How long a "forgot password" link works. */
export const RESET_TTL_MINUTES = 30;
/** How long the link in a new account's welcome email works. */
export const WELCOME_TTL_HOURS = 48;
/** A second request this soon after the last one sends nothing. */
export const RESEND_AFTER_SECONDS = 120;
/** At most this many reset requests from one address in the window below. */
export const MAX_REQUESTS_PER_IP = 5;
export const IP_WINDOW_MINUTES = 15;

export const INVALID_LINK_MESSAGE = "This reset link is not valid or has expired. Ask for a new one.";
/** The same answer whether or not the email has an account, so the form can't be used to find out who does. */
export const REQUEST_ACCEPTED_MESSAGE = `If that email has an account, a reset link is on its way. It works for ${RESET_TTL_MINUTES} minutes.`;
