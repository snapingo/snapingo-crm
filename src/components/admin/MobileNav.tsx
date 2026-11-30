"use client";

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";

// Below the lg breakpoint the sidebar is not shown; this bar sits at the top
// of the panel instead and opens the same sidebar as a drawer. The sidebar's
// content is rendered by the server in PanelShell and handed in as children,
// so the desktop sidebar and this drawer can never drift apart.
export default function MobileNav({
  brand,
  bell,
  children,
}: {
  /** The wordmark + portal title, shown in the bar and at the top of the drawer. */
  brand: ReactNode;
  /** The notification bell, kept reachable without opening the drawer. */
  bell: ReactNode;
  /** The sidebar body: navigation, portal switcher, sign out. */
  children: ReactNode;
}) {
  // The drawer remembers the page it was opened on and counts as open only while
  // that is still the current page, so navigating anywhere closes it without an
  // effect that sets state.
  const pathname = usePathname();
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const open = openedOn === pathname;
  const panelId = useId();
  const openerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => {
    setOpenedOn(null);
    openerRef.current?.focus();
  }, []);

  // Focus lands on the close button when it opens, and the page behind stops scrolling.
  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
      return;
    }
    // Keep Tab inside the drawer while it is open.
    if (e.key !== "Tab") return;
    const focusable = panelRef.current?.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );
    if (!focusable || focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <>
      <header className="print-hide z-30 flex h-14 shrink-0 items-center gap-2 border-b border-ink-100 bg-white px-3 lg:hidden">
        <button
          ref={openerRef}
          type="button"
          onClick={() => setOpenedOn(pathname)}
          aria-label="Open menu"
          aria-expanded={open}
          aria-controls={panelId}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-ink-700 transition hover:bg-ink-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">{brand}</div>
        {bell}
      </header>

      {/* The drawer stays mounted so its server-rendered content isn't rebuilt
          on every open; it is just moved off-screen and made inert when closed. */}
      <div
        className={`print-hide fixed inset-0 z-40 lg:hidden ${open ? "" : "pointer-events-none"}`}
        aria-hidden={!open}
        onKeyDown={onKeyDown}
      >
        <button
          type="button"
          tabIndex={-1}
          aria-label="Close menu"
          onClick={close}
          className={`absolute inset-0 bg-ink-900/50 transition-opacity duration-200 motion-reduce:transition-none ${
            open ? "opacity-100" : "opacity-0"
          }`}
        />
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          // `inert` keeps the closed drawer's links out of the tab order.
          {...(open ? {} : { inert: true })}
          // A tapped link navigates; the pathname effect then closes the drawer.
          onClickCapture={(e) => {
            if ((e.target as HTMLElement).closest("a[href]")) setOpenedOn(null);
          }}
          className={`absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-white shadow-2xl transition-transform duration-200 ease-out motion-reduce:transition-none ${
            open ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex shrink-0 items-center gap-2 border-b border-ink-100 px-4 py-3">
            <div className="min-w-0 flex-1">{brand}</div>
            <button
              ref={closeRef}
              type="button"
              onClick={close}
              aria-label="Close menu"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-ink-700 transition hover:bg-ink-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          {children}
        </div>
      </div>
    </>
  );
}
