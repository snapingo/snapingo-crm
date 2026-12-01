import BookingsListPage from "@/components/admin/bookings/BookingsListPage";

export default function SuperAdminBookingsPage({ searchParams }: { searchParams: Promise<{ q?: string; view?: string; page?: string }> }) {
  return <BookingsListPage basePath="/super-admin" title="Booking Management" subtitle="Manually confirmed bookings." searchParams={searchParams} />;
}
