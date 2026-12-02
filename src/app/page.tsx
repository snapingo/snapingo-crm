import { homePanel } from "@/lib/panel";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BriefcaseBusiness, ShieldCheck, type LucideIcon } from "lucide-react";
import { getSession } from "@/lib/dal";

export const metadata: Metadata = {
  title: "Snapingo CRM",
  robots: { index: false, follow: false },
};

// The CRM has no public home page. Someone already signed in goes straight to
// their own portal; everyone else picks the login that matches their role.
// (Signing in at the wrong one fails exactly like a wrong password - see loginAction.)
const passes: {
  href: string;
  title: string;
  detail: string;
  cta: string;
  icon: LucideIcon;
  stub: string;
}[] = [
  {
    href: "/staff/login",
    title: "Sales team",
    detail: "Leads, follow-ups, quotations and bookings.",
    cta: "Sign in",
    icon: BriefcaseBusiness,
    stub: "bg-brand-600 text-white group-hover:bg-brand-700",
  },
  {
    href: "/admin/login",
    title: "Admin and Super Admin",
    detail: "Team, reports, content and settings.",
    cta: "Sign in",
    icon: ShieldCheck,
    stub: "bg-ink-900 text-white group-hover:bg-ink-700",
  },
];

export default async function Home() {
  const session = await getSession();
  if (session) redirect(homePanel(session));

  return (
    <main className="grid min-h-screen bg-ink-50 lg:grid-cols-[1.15fr_1fr]">
      {/* The photo does the talking: one real destination, one plain sentence. */}
      <section className="relative h-60 overflow-hidden sm:h-72 lg:h-auto">
        <Image
          src="/images/unsplash/1573843981267-be1999ff37cd.jpg"
          alt="Overwater villas and turquoise lagoon in the Maldives"
          fill
          priority
          quality={85}
          sizes="(min-width: 1024px) 55vw, 100vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-ink-900/75 via-ink-900/15 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-6 sm:p-10 lg:p-14">
          <h1 className="max-w-md font-heading text-3xl font-extrabold leading-tight text-white sm:text-4xl lg:text-5xl">
            Every enquiry, quote and booking in one place.
          </h1>
          <p className="mt-3 text-sm text-white/80">Maldives</p>
        </div>
      </section>

      <section className="flex items-center justify-center px-6 py-12 sm:px-10 lg:py-16">
        <div className="w-full max-w-md">
          <span className="relative block h-9 w-[170px]">
            <Image
              src="/snapingo-wordmark-horizontal.png"
              alt="Snapingo"
              fill
              sizes="170px"
              className="object-contain object-left"
              unoptimized
            />
          </span>

          <h2 className="mt-8 font-heading text-2xl font-bold text-ink-900">Pick your desk</h2>
          <p className="mt-1 text-sm text-ink-500">Sign in with the account your team gave you.</p>

          <div className="mt-8 space-y-4">
            {passes.map((pass, i) => (
              <Link
                key={pass.href}
                href={pass.href}
                style={{ animationDelay: `${160 + i * 110}ms` }}
                className="pass-in group relative flex overflow-visible rounded-2xl border border-ink-200 bg-white shadow-[0_10px_28px_-14px_rgba(24,15,23,0.35)] outline-none transition duration-200 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-[0_16px_32px_-14px_rgba(209,14,104,0.35)] focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-ink-50"
              >
                <div className="min-w-0 flex-1 p-5">
                  <p className="font-heading text-lg font-bold leading-snug text-ink-900">{pass.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-ink-500">{pass.detail}</p>
                </div>

                {/* The tear-off stub: a dashed perforation with a notch at each end. */}
                <div className="relative flex w-28 shrink-0 flex-col items-center justify-center gap-2 rounded-r-2xl border-l-2 border-dashed border-ink-200 px-3 py-4 text-center">
                  <span
                    aria-hidden
                    className="absolute -left-[11px] -top-[11px] h-5 w-5 rounded-full border border-ink-200 bg-ink-50"
                  />
                  <span
                    aria-hidden
                    className="absolute -bottom-[11px] -left-[11px] h-5 w-5 rounded-full border border-ink-200 bg-ink-50"
                  />
                  <span className={`grid h-10 w-10 place-items-center rounded-full transition-colors duration-200 ${pass.stub}`}>
                    <pass.icon className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="text-sm font-semibold text-ink-900">{pass.cta}</span>
                </div>
              </Link>
            ))}
          </div>

          <p className="mt-10 text-xs text-ink-500">
            Trouble signing in? Ask an admin to reset your password.
          </p>
        </div>
      </section>
    </main>
  );
}
