import Link from "next/link";
import AuthCard from "@/components/admin/AuthCard";
import LoginForm from "@/components/admin/LoginForm";

// The sign-in card shared by /admin/login and /staff/login.
export default function LoginScreen({
  portal,
  title,
  subtitle,
  notice,
  defaultEmail,
  needsLocation,
}: {
  portal: "ADMIN" | "STAFF";
  title: string;
  subtitle: string;
  /** A short confirmation shown above the form, such as after a password reset. */
  notice?: string;
  defaultEmail?: string;
  /** Staff sign-in only: the office sign-in rule is on, so the form reads the device location. */
  needsLocation?: boolean;
}) {
  return (
    <AuthCard
      title={title}
      subtitle={subtitle}
      below={
        <Link
          href="/"
          className="rounded-lg px-3 py-2 text-sm font-semibold text-ink-500 transition hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          Choose a different desk
        </Link>
      }
    >
      {notice && (
        <p className="mt-6 rounded-xl bg-emerald-50 px-4 py-3 text-center text-sm font-medium text-emerald-800" role="status">
          {notice}
        </p>
      )}
      <LoginForm portal={portal} defaultEmail={defaultEmail} needsLocation={needsLocation} />
    </AuthCard>
  );
}
