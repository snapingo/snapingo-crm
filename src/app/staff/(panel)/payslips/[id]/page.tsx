import { MyPayslip } from "@/components/admin/payroll/PayslipView";

export default async function StaffPayslipPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <MyPayslip id={id} backHref="/staff/payslips" />;
}
