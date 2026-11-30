"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Mail } from "lucide-react";
import { requestPasswordResetAction } from "@/lib/actions/passwordReset";
import { RESEND_AFTER_SECONDS, REQUEST_ACCEPTED_MESSAGE } from "@/lib/passwordResetConfig";

export default function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, startTransition] = useTransition();

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    setError(null);
    startTransition(async () => {
      const data = new FormData();
      data.set("email", email);
      const result = await requestPasswordResetAction(undefined, data);
      if (result && "done" in result) setSent(true);
      else setError(result && "error" in result ? result.error : "Something went wrong. Please try again.");
    });
  }

  if (sent) {
    return (
      <div className="mt-8 space-y-4">
        <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800" role="status">
          {REQUEST_ACCEPTED_MESSAGE}
        </p>
        <p className="text-xs text-ink-500">
          Nothing in your inbox? Look in the spam folder, or{" "}
          <button
            type="button"
            onClick={() => setSent(false)}
            className="font-semibold text-brand-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            try again
          </button>{" "}
          after {Math.round(RESEND_AFTER_SECONDS / 60)} minutes.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 space-y-5">
      <div>
        <label htmlFor="email" className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-ink-900">
          Email
        </label>
        <div className="relative">
          <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
            autoFocus
            className="w-full rounded-xl border border-ink-200 bg-white py-3 pl-11 pr-4 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
            placeholder="Enter your email"
          />
        </div>
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-4 py-2.5 text-sm font-medium text-red-600" role="alert">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="flex w-full items-center justify-center rounded-full bg-brand-600 px-6 py-3.5 text-sm font-semibold text-white shadow-brand transition hover:-translate-y-0.5 hover:bg-brand-700 disabled:pointer-events-none disabled:opacity-60"
      >
        {pending ? "Sending..." : "Send reset link"}
      </button>
    </form>
  );
}
