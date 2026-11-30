import { describe, it, expect } from "vitest";
import { loginInfoEmail, passwordResetEmail, welcomeEmail } from "./emailTemplates";

const base = { name: "Asha", email: "asha@example.com", roleLabel: "Travel Executive", signInUrl: "https://crm.example.com" };

describe("account emails", () => {
  it("every email carries the Snapingo logo from the CRM's own address", () => {
    const mails = [
      passwordResetEmail({ name: "Asha", link: "https://crm.example.com/reset-password?token=t", minutes: 30 }),
      welcomeEmail({ ...base, link: "https://crm.example.com/reset-password?token=t", hours: 48 }),
      loginInfoEmail(base),
    ];
    for (const { html } of mails) expect(html).toContain("/email-logo.png");
  });

  it("the login-info email has no password link, only the sign-in address", () => {
    const { html, subject } = loginInfoEmail(base);
    expect(subject).toBe("Your Snapingo CRM login");
    expect(html).not.toContain("reset-password");
    expect(html).toContain("asha@example.com");
    expect(html).toContain("Travel Executive");
    expect(html).toContain("Forgot password?");
  });

  it("the welcome and reset emails carry their link, and the expiry", () => {
    const welcome = welcomeEmail({ ...base, link: "https://crm.example.com/reset-password?token=abc", hours: 48 });
    expect(welcome.html).toContain("token=abc");
    expect(welcome.html).toContain("48 hours");
    const reset = passwordResetEmail({ name: "Asha", link: "https://crm.example.com/reset-password?token=xyz", minutes: 30 });
    expect(reset.html).toContain("token=xyz");
    expect(reset.html).toContain("30 minutes");
  });

  it("escapes a name so it cannot inject markup", () => {
    const { html } = loginInfoEmail({ ...base, name: "<script>alert(1)</script>" });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });
});
