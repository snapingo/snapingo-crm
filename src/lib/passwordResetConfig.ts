// Numbers and messages for password links. Kept apart from passwordReset.ts
// because that file uses node:crypto, which the browser cannot import.

/** How long a "forgot password" link works. */
export const RESET_TTL_MINUTES = 30;
/** How long the link in a new account's welcome email works. */
export const WELCOME_TTL_HOURS = 48;
/** A second request this soon after the last one sends nothing. */
export const RESEND_AFTER_SECONDS = 120;
/**
 * At most this many reset requests from one internet address in the window below.
 * Generous on purpose: a whole office shares one address, and several people
 * asking at once is normal. The real brake on one mailbox is RESEND_AFTER_SECONDS.
 */
export const MAX_REQUESTS_PER_IP = 30;
export const IP_WINDOW_MINUTES = 15;
/** Attempts to use one specific link (a try the password rules turn down counts). */
export const MAX_ATTEMPTS_PER_LINK = 15;
/** Attempts to use any links from one internet address in the window. */
export const MAX_LINK_ATTEMPTS_PER_IP = 100;

export const INVALID_LINK_MESSAGE = "This reset link is not valid or has expired. Ask for a new one.";
/** The same answer whether or not the email has an account, so the form can't be used to find out who does. */
export const REQUEST_ACCEPTED_MESSAGE = `If that email has an account, a reset link is on its way. It works for ${RESET_TTL_MINUTES} minutes.`;
