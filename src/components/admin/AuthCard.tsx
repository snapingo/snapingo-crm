import type { ReactNode } from "react";
import Image from "next/image";

// The centred white card used by sign in, forgot password and reset password.
export default function AuthCard({
  title,
  subtitle,
  children,
  below,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  /** A line under the card, such as a link back. */
  below?: ReactNode;
}) {
  return (
    <section className="flex min-h-dvh flex-col items-center justify-center bg-ink-50 px-4 py-10 sm:py-16">
      <div className="w-full max-w-sm rounded-3xl border border-ink-100 bg-white p-6 shadow-soft sm:p-8">
        <div className="flex flex-col items-center text-center">
          <span className="relative block h-12 w-12">
            <Image src="/snapingo-icon.png" alt="Snapingo" fill sizes="48px" className="object-contain" unoptimized priority />
          </span>
          <h1 className="mt-4 font-heading text-xl font-bold text-ink-900">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-ink-500">{subtitle}</p>}
        </div>
        {children}
      </div>
      {below && <div className="mt-6">{below}</div>}
    </section>
  );
}
