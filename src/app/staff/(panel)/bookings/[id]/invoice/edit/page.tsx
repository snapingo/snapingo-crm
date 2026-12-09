import InvoiceEditView from "@/components/admin/bookings/InvoiceEditView";

export default async function StaffEditInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <InvoiceEditView id={id} basePath="/staff" />;
}
