import { TeamMembersListPage } from "@/components/admin/cms/SiteContentLists";
import { requireStaffFeature } from "@/lib/dal";

export default async function StaffTeamPage() {
  await requireStaffFeature("teamEdit");
  return <TeamMembersListPage basePath="/staff" />;
}
