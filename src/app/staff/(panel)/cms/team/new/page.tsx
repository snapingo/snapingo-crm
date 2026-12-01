import TeamMemberForm from "@/components/admin/cms/TeamMemberForm";
import { requireStaffFeature } from "@/lib/dal";

export default async function StaffNewTeamPage() {
  await requireStaffFeature("teamEdit");
  return (
    <div>
      <h1 className="font-heading text-2xl font-bold text-ink-900">Add Person</h1>
      <TeamMemberForm />
    </div>
  );
}
