"use client";

import { Printer } from "lucide-react";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="flex items-center gap-2 rounded-full border border-ink-200 px-4 py-2 text-sm font-semibold text-ink-700 transition hover:border-brand-400 print:hidden"
    >
      <Printer className="h-4 w-4" aria-hidden />
      Print or save as PDF
    </button>
  );
}
