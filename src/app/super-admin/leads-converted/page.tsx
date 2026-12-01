import LeadsInboxPage, { type LeadsSearchParams } from "@/components/admin/leads/LeadsInboxPage";

export default function SuperAdminConvertedLeadsPage({ searchParams }: { searchParams: Promise<LeadsSearchParams> }) {
  return (
    <LeadsInboxPage
      basePath="/super-admin/leads"
      searchParams={searchParams}
      title="Converted Leads"
      subtitle="Leads that turned into a booking."
      fixedStatus="CONVERTED"
    />
  );
}
