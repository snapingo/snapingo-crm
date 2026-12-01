import { PayrollRunPage } from "@/components/admin/payroll/PayrollPages";

export const metadata = { title: "Payroll" };

export default async function SuperAdminPayrollMonthPage({ params }: { params: Promise<{ month: string }> }) {
  const { month } = await params;
  return <PayrollRunPage month={month} />;
}
