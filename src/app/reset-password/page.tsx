import type { Metadata } from "next";
import Link from "next/link";
import AuthCard from "@/components/admin/AuthCard";
import ResetPasswordForm from "@/components/admin/ResetPasswordForm";
import { hashFromToken } from "@/lib/passwordReset";
import { INVALID_LINK_MESSAGE } from "@/lib/passwordResetConfig";

// The link carries a secret in its address, so it must never leak to another
// site through the Referer header.
export const metadata: Metadata = {
  title: "Choose a new password | Snapingo",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  // A link that is not even shaped like ours is turned away here. Whether a
  // well-shaped one is still valid is only checked when the form is sent.
  const wellFormed = token !== undefined && hashFromToken(token) !== null;

  if (!wellFormed) {
    return (
      <AuthCard title="Link not valid">
        <p className="mt-8 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" role="alert">
          {INVALID_LINK_MESSAGE}
        </p>
        <Link
          href="/forgot-password"
          className="mt-5 flex w-full items-center justify-center rounded-full bg-brand-600 px-6 py-3.5 text-sm font-semibold text-white shadow-brand transition hover:bg-brand-700"
        >
          Ask for a new link
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Choose a new password">
      <ResetPasswordForm token={token} />
    </AuthCard>
  );
}
