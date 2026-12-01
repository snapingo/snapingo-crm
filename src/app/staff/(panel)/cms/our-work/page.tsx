import { WorkStoriesListPage } from "@/components/admin/cms/SiteContentLists";
import { requireStaffFeature } from "@/lib/dal";

export default async function StaffOurWorkPage() {
  await requireStaffFeature("workEdit");
  return <WorkStoriesListPage basePath="/staff" />;
}
