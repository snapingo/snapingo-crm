import WorkStoryForm from "@/components/admin/cms/WorkStoryForm";
import { requireStaffFeature } from "@/lib/dal";

export default async function StaffNewOurWorkPage() {
  await requireStaffFeature("workEdit");
  return (
    <div>
      <h1 className="font-heading text-2xl font-bold text-ink-900">Add Story</h1>
      <WorkStoryForm />
    </div>
  );
}
