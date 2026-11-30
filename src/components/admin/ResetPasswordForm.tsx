"use client";

import { useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { Check, Circle, Eye, EyeOff, Lock, Wand2 } from "lucide-react";
import { resetPasswordAction } from "@/lib/actions/passwordReset";
import { containsEmailName, isEasyToGuess } from "@/lib/passwordPolicy";

const inputClass =
  "w-full rounded-xl border border-ink-200 bg-white py-3 pr-11 pl-11 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100";
const labelClass = "mb-1.5 block text-xs font-bold uppercase tracking-wide text-ink-900";

// Letters and digits without the look-alikes (0/O, 1/l/I), so a suggested
// password can be read out or copied by hand without mistakes.
const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function suggestPassword(email: string): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    const bytes = crypto.getRandomValues(new Uint32Array(14));
    const pw = Array.from(bytes, (n) => ALPHABET[n % ALPHABET.length]).join("");
    if (/[a-zA-Z]/.test(pw) && /[0-9]/.test(pw) && !isEasyToGuess(pw) && !containsEmailName(pw, email)) return pw;
  }
  return "";
}

function Rule({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className={`flex items-start gap-2 ${ok ? "text-emerald-700" : "text-ink-500"}`}>
      {ok ? <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> : <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-300" aria-hidden />}
      <span>{children}</span>
      <span className="sr-only">{ok ? "(done)" : "(not yet)"}</span>
    </li>
  );
}

export default function ResetPasswordForm({ token, email }: { token: string; email: string }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ portal?: "ADMIN" | "STAFF"; email?: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const emailName = email.split("@")[0] ?? "";
  const typed = password.length > 0;
  const longEnough = password.length >= 8;
  const hasLetterAndNumber = /[a-zA-Z]/.test(password) && /[0-9]/.test(password);
  const notEasy = typed && !isEasyToGuess(password);
  const noEmailName = typed && !containsEmailName(password, email);
  const matches = confirm.length > 0 && password === confirm;
  const ready = longEnough && hasLetterAndNumber && notEasy && noEmailName && matches;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!ready || pending) return;
    setError(null);
    startTransition(async () => {
      // Not a <form action>: React clears the fields of a form after every submit,
      // and having to retype two passwords after one mistake is what we avoid here.
      const data = new FormData();
      data.set("token", token);
      data.set("password", password);
      data.set("confirm", confirm);
      const result = await resetPasswordAction(undefined, data);
      if (result && "done" in result) setDone({ portal: result.portal, email: result.email });
      else setError(result && "error" in result ? result.error : "Something went wrong. Please try again.");
    });
  }

  function suggest() {
    const pw = suggestPassword(email);
    setPassword(pw);
    setConfirm(pw);
    setShow(true);
  }

  if (done) {
    const base = done.portal === "ADMIN" ? "/admin/login" : "/staff/login";
    const href = `${base}?reset=1${done.email ? `&email=${encodeURIComponent(done.email)}` : ""}`;
    return (
      <div className="mt-8 space-y-5">
        <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800" role="status">
          Your password has been changed. Sign in with the new one.
        </p>
        <Link
          href={href}
          className="flex w-full items-center justify-center rounded-full bg-brand-600 px-6 py-3.5 text-sm font-semibold text-white shadow-brand transition hover:bg-brand-700"
        >
          Go to sign in
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-5" noValidate>
      <p className="rounded-lg bg-ink-50 px-3 py-2 text-center text-xs text-ink-500">
        Setting a password for <span className="font-semibold text-ink-900">{email}</span>
      </p>

      <div>
        <label htmlFor="password" className={labelClass}>
          New password
        </label>
        <div className="relative">
          <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <input
            id="password"
            type={show ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            className={inputClass}
            aria-describedby="password-rules"
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? "Hide passwords" : "Show passwords"}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-400 transition hover:text-ink-700"
          >
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <button
          type="button"
          onClick={suggest}
          className="mt-2 inline-flex items-center gap-1.5 rounded-lg py-1 text-xs font-semibold text-brand-700 transition hover:text-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <Wand2 className="h-3.5 w-3.5" aria-hidden />
          Suggest a password for me
        </button>
      </div>

      <ul id="password-rules" className="space-y-1.5 text-xs" aria-live="polite">
        <Rule ok={longEnough}>At least 8 characters</Rule>
        <Rule ok={hasLetterAndNumber}>A letter and a number</Rule>
        <Rule ok={notEasy}>Not an easy password, like Password123 or Welcome@2026</Rule>
        <Rule ok={noEmailName}>
          {emailName.length >= 4 ? `Doesn't contain "${emailName}" from your email` : "Doesn't contain your email name"}
        </Rule>
      </ul>

      <div>
        <label htmlFor="confirm" className={labelClass}>
          Confirm password
        </label>
        <div className="relative">
          <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <input
            id="confirm"
            type={show ? "text" : "password"}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            className={inputClass}
          />
        </div>
        {confirm.length > 0 && (
          <p className={`mt-1.5 text-xs ${matches ? "text-emerald-700" : "text-ink-500"}`} aria-live="polite">
            {matches ? "The two passwords match." : "The two passwords don't match yet."}
          </p>
        )}
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-4 py-2.5 text-sm font-medium text-red-600" role="alert">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={!ready || pending}
        className="flex w-full items-center justify-center rounded-full bg-brand-600 px-6 py-3.5 text-sm font-semibold text-white shadow-brand transition hover:-translate-y-0.5 hover:bg-brand-700 disabled:pointer-events-none disabled:opacity-50"
      >
        {pending ? "Saving..." : "Save password"}
      </button>
    </form>
  );
}
