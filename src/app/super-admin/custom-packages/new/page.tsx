import { redirect } from "next/navigation";

// Building a quotation uses the Admin portal's form.
export default async function SuperAdminNewCustomPackagePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const qs = new URLSearchParams(Object.entries(await searchParams).filter(([, v]) => v) as [string, string][]).toString();
  redirect(`/admin/custom-packages/new${qs ? `?${qs}` : ""}`);
}
