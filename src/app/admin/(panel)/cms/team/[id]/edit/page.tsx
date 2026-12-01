import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import TeamMemberForm from "@/components/admin/cms/TeamMemberForm";

export default async function AdminEditTeamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = await db.teamMember.findUnique({ where: { id } });
  if (!row) notFound();

  return (
    <div>
      <h1 className="font-heading text-2xl font-bold text-ink-900">Edit Person</h1>
      <TeamMemberForm defaults={{ id: row.id, name: row.name, role: row.role, bio: row.bio, photo: row.photo, order: row.order, isPublished: row.isPublished }} />
    </div>
  );
}
