import TripsStagePage from "@/components/admin/bookings/TripsStagePage";

export default function SuperAdminOngoingTripsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  return <TripsStagePage basePath="/super-admin" stage="ONGOING" title="Ongoing Trips" subtitle="Travelling right now" searchParams={searchParams} />;
}
