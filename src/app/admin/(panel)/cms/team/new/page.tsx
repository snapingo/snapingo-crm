import TeamMemberForm from "@/components/admin/cms/TeamMemberForm";

export default async function AdminNewTeamPage() {
  return (
    <div>
      <h1 className="font-heading text-2xl font-bold text-ink-900">Add Person</h1>
      <TeamMemberForm />
    </div>
  );
}
