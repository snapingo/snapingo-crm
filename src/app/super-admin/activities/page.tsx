import LeadActivitiesPage from "@/components/admin/LeadActivitiesPage";

export default function SuperAdminActivitiesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string }>;
}) {
  return <LeadActivitiesPage basePath="/super-admin" searchParams={searchParams} />;
}
