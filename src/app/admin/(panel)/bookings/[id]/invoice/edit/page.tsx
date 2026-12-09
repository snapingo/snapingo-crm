import InvoiceEditView from "@/components/admin/bookings/InvoiceEditView";

export default async function AdminEditInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <InvoiceEditView id={id} basePath="/admin" />;
}
