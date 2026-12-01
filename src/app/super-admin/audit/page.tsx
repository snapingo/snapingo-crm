import AuditPage, { type AuditSearchParams } from "@/components/admin/audit/AuditPage";

export const metadata = { title: "Audit log" };

export default function SuperAdminAuditPage({ searchParams }: { searchParams: Promise<AuditSearchParams> }) {
  return <AuditPage searchParams={searchParams} />;
}
