import TripsStagePage from "@/components/admin/bookings/TripsStagePage";

export default function SuperAdminUpcomingTripsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  return <TripsStagePage basePath="/super-admin" stage="UPCOMING" title="Upcoming Trips" subtitle="Departing soon" searchParams={searchParams} />;
}
