import LeadDetailView from "@/components/admin/leads/LeadDetailView";

export default async function SuperAdminLeadDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LeadDetailView basePath="/super-admin/leads" leadId={id} />;
}
