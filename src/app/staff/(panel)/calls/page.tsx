import { requireStaffFeature } from "@/lib/dal";
import CallsPage, { type CallsSearchParams } from "@/components/admin/calls/CallsPage";

export default async function StaffCallsPage({ searchParams }: { searchParams: Promise<CallsSearchParams> }) {
  await requireStaffFeature("leads");
  return <CallsPage basePath="/staff" searchParams={searchParams} />;
}
