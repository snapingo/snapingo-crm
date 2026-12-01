import { requireSuperAdmin } from "@/lib/dal";
import { AnyPayslip } from "@/components/admin/payroll/PayslipView";

export const metadata = { title: "Payslip" };

export default async function SuperAdminPayslipPage({ params }: { params: Promise<{ month: string; id: string }> }) {
  await requireSuperAdmin();
  const { month, id } = await params;
  return <AnyPayslip id={id} month={month} />;
}
