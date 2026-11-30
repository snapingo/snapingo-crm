import type { Metadata } from "next";
import LoginScreen from "@/components/admin/LoginScreen";

export const metadata: Metadata = {
  title: "Staff Portal | Snapingo",
  robots: { index: false, follow: false },
};

// Strictly the staff sign-in form, every time this URL is visited - see
// the matching comment in admin/login/page.tsx for why the old
// "already logged in, bounce to a dashboard" redirect was removed (it
// fired for ANY session regardless of role, so visiting this page while
// signed in as admin silently dropped the visitor into the admin panel
// instead of ever showing this form).
export default async function StaffLoginPage({ searchParams }: { searchParams: Promise<{ reset?: string; email?: string }> }) {
  const { reset, email } = await searchParams;
  return (
    <LoginScreen
      portal="STAFF"
      title="Staff Portal"
      subtitle="Sign in to the Snapingo staff panel."
      notice={reset === "1" ? "Password changed. Sign in with your new password." : undefined}
      defaultEmail={email && email.length <= 254 ? email : undefined}
    />
  );
}
