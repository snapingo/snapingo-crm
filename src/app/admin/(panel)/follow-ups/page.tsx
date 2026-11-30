import FollowUpsPage, { type FollowUpsSearchParams } from "@/components/admin/followups/FollowUpsPage";

export default function AdminFollowUpsPage({ searchParams }: { searchParams: Promise<FollowUpsSearchParams> }) {
  return <FollowUpsPage basePath="/admin" searchParams={searchParams} />;
}
