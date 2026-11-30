import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/dal";

export const metadata: Metadata = {
  title: "Snapingo CRM",
  robots: { index: false, follow: false },
};

// The CRM has no public home page. Someone already signed in goes straight to
// their own portal; everyone else picks the login that matches their role.
// (Signing in at the wrong one fails exactly like a wrong password - see loginAction.)
export default async function Home() {
  const session = await getSession();
  if (session) redirect(session.role === "ADMIN" ? "/admin" : "/staff");

  const card =
    "rounded-2xl border border-ink-100 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-brand-200";

  return (
    <main className="flex min-h-screen items-center justify-center bg-ink-50/60 px-4 py-16">
      <div className="w-full max-w-md text-center">
        <span className="relative mx-auto block h-9 w-[170px]">
          <Image
            src="/snapingo-wordmark-horizontal.png"
            alt="Snapingo"
            fill
            sizes="170px"
            className="object-contain"
            unoptimized
            priority
          />
        </span>
        <h1 className="mt-6 font-heading text-2xl font-bold text-ink-900">Snapingo CRM</h1>
        <p className="mt-1 text-sm text-ink-500">Choose how you sign in.</p>

        <div className="mt-8 grid gap-3">
          <Link href="/staff/login" className={card}>
            <p className="font-heading text-lg font-bold text-ink-900">Sales team</p>
            <p className="mt-0.5 text-sm text-ink-500">Leads, follow-ups, quotations and bookings.</p>
          </Link>
          <Link href="/admin/login" className={card}>
            <p className="font-heading text-lg font-bold text-ink-900">Admin &amp; Super Admin</p>
            <p className="mt-0.5 text-sm text-ink-500">Team, reports, content and settings.</p>
          </Link>
        </div>
      </div>
    </main>
  );
}
