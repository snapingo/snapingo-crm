"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import type { StaffRole } from "@/generated/prisma/client";
import { loginAction, type LoginState } from "@/lib/actions/auth";

// The server action only says what went wrong. This form also remembers the email
// that was typed, because React clears the fields after every submit and having
// to retype the email after a typo in the password is needlessly annoying.
type FormResult = (NonNullable<LoginState> & { email?: string }) | undefined;
const initialState: FormResult = undefined;

export default function LoginForm({ portal, defaultEmail = "" }: { portal: StaffRole; defaultEmail?: string }) {
  const [state, action, pending] = useActionState(
    async (prevState: FormResult, formData: FormData): Promise<FormResult> => {
      const result = await loginAction(portal, prevState, formData);
      return result ? { ...result, email: String(formData.get("email") ?? "") } : result;
    },
    initialState
  );
  const [showPassword, setShowPassword] = useState(false);

  return (
    <form action={action} className="mt-8 space-y-5">
      <div>
        <label htmlFor="email" className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-ink-900">
          Email
        </label>
        <div className="relative">
          <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="username"
            defaultValue={state?.email ?? defaultEmail}
            className="w-full rounded-xl border border-ink-200 bg-white py-3 pl-11 pr-4 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
            placeholder="Enter your email"
          />
        </div>
      </div>

      <div>
        <label htmlFor="password" className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-ink-900">
          Password
        </label>
        <div className="relative">
          <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            required
            autoComplete="current-password"
            className="w-full rounded-xl border border-ink-200 bg-white py-3 pr-11 pl-11 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
            placeholder="••••••••"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-400 transition hover:text-ink-700"
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <div className="-mt-2 text-right">
        <Link href="/forgot-password" className="text-xs font-semibold text-ink-500 transition hover:text-brand-700">
          Forgot password?
        </Link>
      </div>

      {state?.error && (
        <p className="rounded-lg bg-red-50 px-4 py-2.5 text-sm font-medium text-red-600">{state.error}</p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="flex w-full items-center justify-center gap-2 rounded-full bg-brand-600 px-6 py-3.5 text-sm font-semibold text-white shadow-brand transition hover:-translate-y-0.5 hover:bg-brand-700 disabled:pointer-events-none disabled:opacity-60"
      >
        {pending ? "Signing in..." : "Sign In"}
      </button>
    </form>
  );
}
