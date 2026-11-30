import type { Metadata } from "next";
import LoginScreen from "@/components/admin/LoginScreen";

export const metadata: Metadata = {
  title: "Admin Portal | Snapingo",
  robots: { index: false, follow: false },
};

// Strictly the admin sign-in form, every time this URL is visited - no
// "already logged in, bounce to a dashboard" redirect here. That used to
// fire for ANY existing session regardless of its role, so visiting this
// page while signed in as staff silently dropped the visitor into the
// staff panel instead of ever showing this form. Submitting the form below
// (loginAction) still creates a fresh session and redirects to the right
// panel for whoever just authenticated - this only removes the bounce that
// happened before any credentials were even entered.
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reset?: string; email?: string }> }) {
  const { reset, email } = await searchParams;
  return (
    <LoginScreen
      portal="ADMIN"
      title="Admin Portal"
      subtitle="Sign in to the Snapingo admin panel."
      notice={reset === "1" ? "Password changed. Sign in with your new password." : undefined}
      defaultEmail={email && email.length <= 254 ? email : undefined}
    />
  );
}
