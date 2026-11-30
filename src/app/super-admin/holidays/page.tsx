import Link from "next/link";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/dal";
import { todayIst, ymd } from "@/lib/attendanceData";
import { DeleteHoliday, HolidayForms } from "@/components/admin/attendance/Forms";
import { fmtDay } from "@/components/admin/attendance/status";

export const metadata = { title: "Holidays" };

export default async function HolidaysPage() {
  await requireSuperAdmin();
  const today = todayIst();
  const year = today.slice(0, 4);
  const holidays = await db.holiday.findMany({ where: { date: { gte: new Date(`${year}-01-01T00:00:00Z`) } }, orderBy: { date: "asc" } });
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link href="/super-admin/attendance" className="text-sm font-medium text-ink-500 hover:text-ink-900">
          Back to team attendance
        </Link>
        <h1 className="mt-2 font-heading text-2xl font-bold text-ink-900">Holidays</h1>
        <p className="mt-1 text-sm text-ink-500">Holidays are not counted as absent, and leave does not use them up.</p>
      </div>
      <HolidayForms today={today} />
      <section className="rounded-2xl border border-ink-100 bg-white shadow-sm">
        <h2 className="border-b border-ink-100 px-5 py-4 font-heading text-base font-bold text-ink-900">From {year}</h2>
        {holidays.length === 0 ? (
          <p className="px-5 py-6 text-sm text-ink-500">No holidays added yet.</p>
        ) : (
          <ul className="divide-y divide-ink-100">
            {holidays.map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                <span>
                  <span className="font-medium text-ink-900">{h.name}</span> <span className="text-ink-500">{fmtDay(ymd(h.date))} {ymd(h.date).slice(0, 4)}</span>
                </span>
                <DeleteHoliday id={h.id} name={h.name} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
