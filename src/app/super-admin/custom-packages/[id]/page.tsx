import CustomPackageDetailView from "@/components/admin/customPackages/CustomPackageDetailView";

export default async function SuperAdminCustomPackagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CustomPackageDetailView basePath="/super-admin" id={id} />;
}
