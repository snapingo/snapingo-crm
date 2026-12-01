import CallsPage, { type CallsSearchParams } from "@/components/admin/calls/CallsPage";

export default function SuperAdminCallsPage({ searchParams }: { searchParams: Promise<CallsSearchParams> }) {
  return <CallsPage basePath="/super-admin" searchParams={searchParams} />;
}
