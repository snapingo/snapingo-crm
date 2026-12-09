import InvoiceEditView from "@/components/admin/bookings/InvoiceEditView";

export default async function SuperAdminEditInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <InvoiceEditView id={id} basePath="/super-admin" />;
}
