import { describe, it, expect } from "vitest";
import { brevoErrorMessage, brevoPayload, pickEmailProvider } from "./emailProviders";

describe("pickEmailProvider", () => {
  it("prefers Brevo when its key is set, falls back to Resend, else null", () => {
    expect(pickEmailProvider({ BREVO_API_KEY: "xkeysib-1", RESEND_API_KEY: "re_1" })).toBe("brevo");
    expect(pickEmailProvider({ RESEND_API_KEY: "re_1" })).toBe("resend");
    expect(pickEmailProvider({ BREVO_API_KEY: "xkeysib-1" })).toBe("brevo");
    expect(pickEmailProvider({})).toBeNull();
  });

  it("treats blank or whitespace keys as not set", () => {
    expect(pickEmailProvider({ BREVO_API_KEY: "  ", RESEND_API_KEY: "re_1" })).toBe("resend");
    expect(pickEmailProvider({ BREVO_API_KEY: "", RESEND_API_KEY: "" })).toBeNull();
  });
});

describe("brevoPayload", () => {
  const base = {
    senderName: "Snapingo",
    senderAddress: "bookings@snapingo.com",
    to: "traveller@example.com",
    subject: "Your itinerary",
    html: "<p>Hi</p>",
  };

  it("builds the minimal body", () => {
    expect(brevoPayload(base)).toEqual({
      sender: { name: "Snapingo", email: "bookings@snapingo.com" },
      to: [{ email: "traveller@example.com" }],
      subject: "Your itinerary",
      htmlContent: "<p>Hi</p>",
    });
  });

  it("adds reply-to and base64 attachments only when given", () => {
    const body = brevoPayload({
      ...base,
      replyTo: "info@snapingo.com",
      attachments: [{ filename: "itinerary.pdf", content: Buffer.from("PDF!") }],
    });
    expect(body.replyTo).toEqual({ email: "info@snapingo.com" });
    expect(body.attachment).toEqual([{ name: "itinerary.pdf", content: Buffer.from("PDF!").toString("base64") }]);
    expect(brevoPayload({ ...base, attachments: [] })).not.toHaveProperty("attachment");
  });
});

describe("brevoErrorMessage", () => {
  it("explains the common failures without leaking the response body", () => {
    expect(brevoErrorMessage(401, { message: "Key not found" })).toMatch(/API key/);
    expect(brevoErrorMessage(400, { message: "Sender is not valid" })).toMatch(/Senders, domains/);
    expect(brevoErrorMessage(429, null)).toMatch(/limit/);
  });
  it("falls back to Brevo's own message, then to the status", () => {
    expect(brevoErrorMessage(400, { message: "Invalid email" })).toBe("Invalid email");
    expect(brevoErrorMessage(500, "oops")).toBe("Brevo returned an error (500).");
  });
});

import { DEFAULT_BOOKINGS_ADDRESS, DEFAULT_INFO_ADDRESS, senderAddressFor } from "./emailProviders";

describe("senderAddressFor", () => {
  it("sends booking paperwork from the bookings mailbox", () => {
    for (const kind of ["ITINERARY", "INVOICE", "VOUCHER"] as const) {
      expect(senderAddressFor(kind)).toBe(DEFAULT_BOOKINGS_ADDRESS);
    }
  });

  it("sends everything else (general, password reset, welcome) from the info mailbox", () => {
    expect(senderAddressFor("CUSTOM")).toBe(DEFAULT_INFO_ADDRESS);
  });

  it("lets the mailboxes be changed from the environment, ignoring blanks", () => {
    expect(senderAddressFor("INVOICE", { EMAIL_FROM_BOOKINGS: "trips@example.com" })).toBe("trips@example.com");
    expect(senderAddressFor("CUSTOM", { EMAIL_FROM_INFO: "hello@example.com" })).toBe("hello@example.com");
    expect(senderAddressFor("INVOICE", { EMAIL_FROM_BOOKINGS: "   " })).toBe(DEFAULT_BOOKINGS_ADDRESS);
  });
});

import { smtpErrorMessage } from "./emailProviders";

describe("smtp provider", () => {
  it("is chosen when the SMTP login and key are both set, after the API key and before Resend", () => {
    expect(pickEmailProvider({ BREVO_SMTP_LOGIN: "x@smtp-brevo.com", BREVO_SMTP_KEY: "k" })).toBe("smtp");
    expect(pickEmailProvider({ BREVO_SMTP_LOGIN: "x@smtp-brevo.com" })).toBeNull();
    expect(pickEmailProvider({ BREVO_SMTP_KEY: "k", RESEND_API_KEY: "re_1" })).toBe("resend");
    expect(pickEmailProvider({ BREVO_API_KEY: "xkeysib-1", BREVO_SMTP_LOGIN: "a", BREVO_SMTP_KEY: "b" })).toBe("brevo");
  });

  it("explains failures without leaking credentials", () => {
    expect(smtpErrorMessage({ code: "EAUTH", message: "Invalid login: 535 secret-key" })).not.toContain("secret-key");
    expect(smtpErrorMessage({ code: "EAUTH" })).toMatch(/login or key/);
    expect(smtpErrorMessage({ code: "ETIMEDOUT" })).toMatch(/Could not reach/);
    expect(smtpErrorMessage({ responseCode: 553, response: "553 Sender is not valid" })).toMatch(/Senders, domains/);
    expect(smtpErrorMessage({ responseCode: 451 })).toMatch(/code 451/);
    expect(smtpErrorMessage(undefined)).toBe("Sending the email failed.");
  });
});
