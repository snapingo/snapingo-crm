import { requireStaffFeature } from "@/lib/dal";
import FollowUpsPage, { type FollowUpsSearchParams } from "@/components/admin/followups/FollowUpsPage";

export default async function StaffFollowUpsPage({ searchParams }: { searchParams: Promise<FollowUpsSearchParams> }) {
  await requireStaffFeature("leads");
  return <FollowUpsPage basePath="/staff" searchParams={searchParams} />;
}
