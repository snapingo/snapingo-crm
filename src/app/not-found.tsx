import type { Metadata } from "next";
import Link from "next/link";
import { Compass, Home } from "lucide-react";

export const metadata: Metadata = {
  title: "Page Not Found | Snapingo CRM",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <section className="flex min-h-[70vh] items-center bg-ink-50/60 py-20">
      <div className="container-app">
        <div className="mx-auto max-w-lg text-center">
          <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-brand-100">
            <Compass className="h-10 w-10 text-brand-600" />
          </div>
          <p className="mt-6 font-heading text-6xl font-extrabold text-brand-600">404</p>
          <h1 className="mt-3 font-heading text-2xl font-bold text-ink-900 sm:text-3xl">Page not found</h1>
          <p className="mt-3 text-base text-ink-900">
            This page doesn&apos;t exist or may have moved. Head back and pick up where you left off.
          </p>
          <div className="mx-auto mt-8 flex w-max">
            <Link
              href="/"
              className="flex items-center justify-center gap-2 rounded-full bg-brand-600 px-6 py-3 text-sm font-semibold text-white shadow-brand transition hover:-translate-y-0.5 hover:bg-brand-700"
            >
              <Home className="h-4 w-4" />
              Back to CRM
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
