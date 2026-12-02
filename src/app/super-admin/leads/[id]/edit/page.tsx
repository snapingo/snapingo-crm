import CustomPackageFormPage from "@/components/admin/customPackages/CustomPackageFormPage";

export default async function SuperAdminEditLeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CustomPackageFormPage basePath="/super-admin" editLeadId={id} />;
}
