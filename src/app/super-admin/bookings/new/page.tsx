import { redirect } from "next/navigation";

// Creating a booking uses the Admin portal's form.
export default async function SuperAdminNewBookingPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const qs = new URLSearchParams(Object.entries(await searchParams).filter(([, v]) => v) as [string, string][]).toString();
  redirect(`/admin/bookings/new${qs ? `?${qs}` : ""}`);
}
