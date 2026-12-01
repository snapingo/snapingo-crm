import { redirect } from "next/navigation";

export default async function SuperAdminInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/admin/bookings/${id}/invoice`);
}
