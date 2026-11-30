// Provider plumbing for src/lib/email.ts. Kept free of the database and of
// `server-only` so the request shape and error handling can be unit-tested.

export type EmailProvider = "brevo" | "resend";

/**
 * Which provider is configured. Brevo wins when its key is present (that is the
 * one being switched to); Resend stays as the fallback so nothing breaks while
 * only the old key exists. null = email is not set up at all.
 */
export function pickEmailProvider(env: Readonly<Record<string, string | undefined>>): EmailProvider | null {
  if (env.BREVO_API_KEY?.trim()) return "brevo";
  if (env.RESEND_API_KEY?.trim()) return "resend";
  return null;
}

export type BrevoInput = {
  senderName: string;
  senderAddress: string;
  replyTo?: string;
  to: string;
  subject: string;
  html: string;
  attachments?: { filename: string; content: Buffer }[];
};

/** The JSON body for Brevo's POST /v3/smtp/email. */
export function brevoPayload(input: BrevoInput) {
  return {
    sender: { name: input.senderName, email: input.senderAddress },
    to: [{ email: input.to }],
    ...(input.replyTo ? { replyTo: { email: input.replyTo } } : {}),
    subject: input.subject,
    htmlContent: input.html,
    ...(input.attachments?.length
      ? { attachment: input.attachments.map((a) => ({ name: a.filename, content: a.content.toString("base64") })) }
      : {}),
  };
}

/** A message staff can act on, from Brevo's error response (never the raw body, never the key). */
export function brevoErrorMessage(status: number, body: unknown): string {
  const message =
    typeof body === "object" && body && "message" in body && typeof (body as { message: unknown }).message === "string"
      ? (body as { message: string }).message
      : null;

  if (status === 401) return "Brevo rejected the API key. Check BREVO_API_KEY and that its IP restriction allows this server.";
  if (status === 403 || /sender|not valid|not verified|domain/i.test(message ?? "")) {
    return `Brevo refused the sender address - add and verify it under Senders, domains in Brevo.${message ? ` (${message})` : ""}`;
  }
  if (status === 429) return "Brevo's sending limit was reached. Try again later.";
  return message ?? `Brevo returned an error (${status}).`;
}

const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

export async function sendViaBrevo(apiKey: string, input: BrevoInput): Promise<{ ok: true } | { ok: false; error: string }> {
  const response = await fetch(BREVO_URL, {
    method: "POST",
    headers: { "api-key": apiKey, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(brevoPayload(input)),
    // A hung provider must not hang the server action behind the Send button.
    signal: AbortSignal.timeout(20_000),
  });
  if (response.ok) return { ok: true };

  const body = await response.json().catch(() => null);
  return { ok: false, error: brevoErrorMessage(response.status, body) };
}

// ---------------------------------------------------------------------------
// Which mailbox an email is sent from. Booking paperwork (itinerary, invoice,
// voucher) comes from the bookings mailbox; everything else - general replies,
// password resets, welcome emails - from the info mailbox. Both can be changed
// with EMAIL_FROM_BOOKINGS / EMAIL_FROM_INFO without touching code. The address
// must be on a domain/sender verified in Brevo, or Brevo refuses to send.
// ---------------------------------------------------------------------------

export const DEFAULT_BOOKINGS_ADDRESS = "bookings@snapingo.com";
export const DEFAULT_INFO_ADDRESS = "info@snapingo.com";

export type EmailKindLike = "ITINERARY" | "INVOICE" | "VOUCHER" | "CUSTOM";

const BOOKING_KINDS: readonly string[] = ["ITINERARY", "INVOICE", "VOUCHER"];

export function senderAddressFor(
  kind: EmailKindLike,
  env: Readonly<Record<string, string | undefined>> = {},
): string {
  const bookings = env.EMAIL_FROM_BOOKINGS?.trim() || DEFAULT_BOOKINGS_ADDRESS;
  const info = env.EMAIL_FROM_INFO?.trim() || DEFAULT_INFO_ADDRESS;
  return BOOKING_KINDS.includes(kind) ? bookings : info;
}
