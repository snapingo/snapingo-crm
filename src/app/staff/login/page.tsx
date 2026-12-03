import type { Metadata } from "next";
import LoginScreen from "@/components/admin/LoginScreen";
import { getAttendanceSettings } from "@/lib/attendanceData";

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
export default async function StaffLoginPage({ searchParams }: { searchParams: Promise<{ reset?: string; email?: string; idle?: string }> }) {
  const { reset, email, idle } = await searchParams;
  // If reading this fails the form simply does not ask for a location; the server still enforces the rule.
  const needsLocation = await getAttendanceSettings().then((s) => s.requireOfficeLogin).catch(() => false);
  return (
    <LoginScreen
      portal="STAFF"
      title="Staff Portal"
      subtitle="Sign in to the Snapingo staff panel."
      notice={reset === "1" ? "Password changed. Sign in with your new password." : idle === "break" ? "You were signed out because your break time for today reached its limit, and your day was checked out. Sign in again to continue." : idle === "1" ? "You were signed out because there was no activity for a while, and your day was checked out. Sign in again to continue." : undefined}
      defaultEmail={email && email.length <= 254 ? email : undefined}
      needsLocation={needsLocation}
    />
  );
}
