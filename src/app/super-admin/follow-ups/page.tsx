import FollowUpsPage, { type FollowUpsSearchParams } from "@/components/admin/followups/FollowUpsPage";

export default function SuperAdminFollowUpsPage({ searchParams }: { searchParams: Promise<FollowUpsSearchParams> }) {
  return <FollowUpsPage basePath="/super-admin" searchParams={searchParams} />;
}
