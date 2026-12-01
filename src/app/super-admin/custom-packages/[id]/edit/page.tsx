import { redirect } from "next/navigation";

export default async function SuperAdminEditCustomPackagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/admin/custom-packages/${id}/edit`);
}
