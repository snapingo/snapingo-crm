import { Suspense, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRightLeft, LogOut, ShieldCheck } from "lucide-react";
import { logoutAction } from "@/lib/actions/auth";
import PanelNav from "@/components/admin/PanelNav";
import MobileNav from "@/components/admin/MobileNav";
import AutoRefresh from "@/components/admin/AutoRefresh";
import FormDraftKeeper from "@/components/admin/FormDraftKeeper";
import PanelBackButton from "@/components/admin/PanelBackButton";
import NotificationBell from "@/components/admin/NotificationBell";
import { NotificationProvider } from "@/components/admin/NotificationCenter";
import { UploadsProvider } from "@/components/admin/UploadsProvider";
import IdleGuard from "@/components/admin/attendance/IdleGuard";
import AutoCheckIn from "@/components/admin/attendance/AutoCheckIn";
import type { AttendancePrompt } from "@/lib/attendancePrompt";

export type PanelNavItem = {
  href: string;
  label: string;
  icon: ReactNode;
  badge?: number;
};

export type PanelNavSection = {
  heading?: string;
  items: PanelNavItem[];
};

export type PanelSwitcherLink = { label: string; href: string };

export default function PanelShell({
  title,
  rootHref,
  sections,
  children,
  uploadsEnabled = false,
  switcher = [],
  leadsBasePath: leadsBasePathOverride,
  idle,
  attendance,
}: {
  title: string;
  rootHref: string;
  sections: PanelNavSection[];
  children: ReactNode;
  // Whether a blob store is wired up, read once in the layout and shared with
  // every image field below via UploadsProvider.
  uploadsEnabled?: boolean;
  // The other portals this account may open (see accessiblePortals in
  // src/lib/portals/registry.ts). Empty = nothing is shown.
  switcher?: PanelSwitcherLink[];
  // Where the notification bell sends a "new lead" click. Defaults to this
  // panel's own /leads; a portal with no leads pages of its own (Super
  // Admin) points it at another portal's.
  leadsBasePath?: string;
  /** Sign the person out after this many idle minutes (omit for no idle sign-out). */
  idle?: { timeoutMinutes: number; breakExcusedUntilMs: number | null };
  /** Present when this account marks attendance; `prompt` is null once today needs nothing. */
  attendance?: { prompt: AttendancePrompt | null; href: string };
}) {
  const leadsBasePath = leadsBasePathOverride ?? `${rootHref}/leads`;

  // The brand block is used twice (desktop sidebar, mobile bar and drawer), so
  // it is built once. The brand wordmark (pink icon + pink lettering) rather
  // than the icon beside plain text, so the panel carries the actual logo.
  const brand = (
    <div className="min-w-0">
      <span className="relative block h-8 w-[152px]">
        <Image
          src="/snapingo-wordmark-horizontal.png"
          alt="Snapingo"
          fill
          sizes="152px"
          className="object-contain object-left"
          unoptimized
        />
      </span>
      <p className="mt-1.5 flex items-center gap-1.5 truncate font-heading text-[13px] font-semibold text-ink-700">
        <ShieldCheck className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
        {title}
      </p>
    </div>
  );

  // The sidebar body is shared by the desktop sidebar and the mobile drawer.
  const sidebarBody = (
    <>
      <div className="scrollbar-thin flex-1 overflow-y-auto">
        <Suspense fallback={null}>
          <PanelNav sections={sections} rootHref={rootHref} />
        </Suspense>
      </div>

      <div className="shrink-0 border-t border-ink-100 p-4">
        {switcher.length > 0 && (
          <div className="mb-3 space-y-1">
            <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-ink-400">Switch portal</p>
            {switcher.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-ink-700 transition hover:bg-ink-50 hover:text-brand-700"
              >
                <ArrowRightLeft className="h-4 w-4 text-ink-400" aria-hidden />
                {link.label}
              </Link>
            ))}
          </div>
        )}
        <form action={logoutAction}>
          <button
            type="submit"
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-ink-700 transition hover:bg-ink-100"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </form>
      </div>
    </>
  );

  return (
    <NotificationProvider>
      <UploadsProvider enabled={uploadsEnabled}>
        {/* h-dvh, not h-screen: on a phone the browser's address bar changes
            the visible height, and 100vh would push the bottom of the page
            under it. */}
        <div className="flex h-dvh overflow-hidden bg-ink-50/60 print:h-auto print:overflow-visible">
          <AutoRefresh />
          <Suspense fallback={null}>
            <FormDraftKeeper />
          </Suspense>

          {/* lg and up: the permanent sidebar. */}
          <aside className="print-hide hidden h-full w-64 shrink-0 flex-col border-r border-ink-100 bg-white lg:flex">
            <div className="flex shrink-0 items-center gap-2.5 border-b border-ink-100 px-6 py-5">
              <div className="min-w-0 flex-1">{brand}</div>
              <NotificationBell leadsBasePath={leadsBasePath} align="left" />
            </div>
            {sidebarBody}
          </aside>

          {/* min-w-0 lets this column shrink below its content's width, so a
              wide table scrolls inside its own wrapper instead of stretching
              the whole page sideways on a phone. */}
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden print:overflow-visible">
            {/* Below lg: a top bar with the menu button replaces the sidebar. */}
            <MobileNav brand={brand} bell={<NotificationBell leadsBasePath={leadsBasePath} align="right" />}>
              {sidebarBody}
            </MobileNav>

            {/* relative: makes <main> the containing block for any absolutely
                positioned descendant (an sr-only label, a hidden input). Without
                it they resolve against the page itself, and one far down a long
                form stretches the document - a second scrollbar and a blank
                band below the panel. */}
            <main className="relative flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 print:h-auto print:overflow-visible">
              <PanelBackButton />
              {attendance && <AutoCheckIn prompt={attendance.prompt} attendanceHref={attendance.href} />}
              {children}
              {idle && idle.timeoutMinutes > 0 && <IdleGuard timeoutMinutes={idle.timeoutMinutes} breakExcusedUntilMs={idle.breakExcusedUntilMs} />}
            </main>
          </div>
        </div>
      </UploadsProvider>
    </NotificationProvider>
  );
}
