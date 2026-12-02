import { requireStaffFeature } from "@/lib/dal";
import CustomPackageFormPage from "@/components/admin/customPackages/CustomPackageFormPage";

export default async function SuperAdminEditCustomPackagePage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaffFeature("customPackages");
  const { id } = await params;
  return <CustomPackageFormPage basePath="/super-admin" isNew={false} customPackageId={id} />;
}
