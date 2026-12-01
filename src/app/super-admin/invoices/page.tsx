import InvoicesListPage from "@/components/admin/bookings/InvoicesListPage";

export default function SuperAdminInvoicesPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  return <InvoicesListPage basePath="/super-admin" searchParams={searchParams} />;
}
