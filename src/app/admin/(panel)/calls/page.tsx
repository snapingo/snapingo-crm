import CallsPage, { type CallsSearchParams } from "@/components/admin/calls/CallsPage";

export default function AdminCallsPage({ searchParams }: { searchParams: Promise<CallsSearchParams> }) {
  return <CallsPage basePath="/admin" searchParams={searchParams} />;
}
