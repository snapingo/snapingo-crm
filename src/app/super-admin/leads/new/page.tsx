import NewLeadView from "@/components/admin/leads/NewLeadView";

export const metadata = { title: "Add lead" };

export default function NewLeadPage() {
  return <NewLeadView basePath="/super-admin" />;
}
