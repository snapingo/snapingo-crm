import TripsStagePage from "@/components/admin/bookings/TripsStagePage";

export default function SuperAdminTripsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  return <TripsStagePage basePath="/super-admin" stage="COMPLETE" title="Complete Trips" subtitle="Trips whose travel dates are over" searchParams={searchParams} />;
}
