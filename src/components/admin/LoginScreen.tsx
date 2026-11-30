import Link from "next/link";
import AuthCard from "@/components/admin/AuthCard";
import LoginForm from "@/components/admin/LoginForm";

// The sign-in card shared by /admin/login and /staff/login.
export default function LoginScreen({
  portal,
  title,
  subtitle,
}: {
  portal: "ADMIN" | "STAFF";
  title: string;
  subtitle: string;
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
      <LoginForm portal={portal} />
    </AuthCard>
  );
}
