import Image from "next/image";
import Link from "next/link";
import LoginForm from "@/components/admin/LoginForm";

// The sign-in card shared by /admin/login and /staff/login. It works at every
// screen size: the panel behind it is responsive now, so there is no reason to
// turn a phone away at the door.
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
    <section className="flex min-h-dvh flex-col items-center justify-center bg-ink-50 px-4 py-10 sm:py-16">
      <div className="w-full max-w-sm rounded-3xl border border-ink-100 bg-white p-6 shadow-soft sm:p-8">
        <div className="flex flex-col items-center text-center">
          <span className="relative block h-12 w-12">
            <Image src="/snapingo-icon.png" alt="Snapingo" fill sizes="48px" className="object-contain" unoptimized priority />
          </span>
          <h1 className="mt-4 font-heading text-xl font-bold text-ink-900">{title}</h1>
          <p className="mt-1.5 text-sm text-ink-500">{subtitle}</p>
        </div>

        <LoginForm portal={portal} />
      </div>

      <Link
        href="/"
        className="mt-6 rounded-lg px-3 py-2 text-sm font-semibold text-ink-500 transition hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
      >
        Choose a different desk
      </Link>
    </section>
  );
}
