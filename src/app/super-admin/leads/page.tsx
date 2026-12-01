import LeadsInboxPage, { type LeadsSearchParams } from "@/components/admin/leads/LeadsInboxPage";

export default function SuperAdminLeadsPage({ searchParams }: { searchParams: Promise<LeadsSearchParams> }) {
  return <LeadsInboxPage basePath="/super-admin/leads" searchParams={searchParams} />;
}
