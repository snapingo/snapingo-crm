import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import WorkStoryForm from "@/components/admin/cms/WorkStoryForm";

export default async function AdminEditOurWorkPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = await db.workStory.findUnique({ where: { id } });
  if (!row) notFound();

  return (
    <div>
      <h1 className="font-heading text-2xl font-bold text-ink-900">Edit Story</h1>
      <WorkStoryForm defaults={{ id: row.id, title: row.title, destination: row.destination, description: row.description, photo: row.photo, tripDate: row.tripDate ? row.tripDate.toISOString().slice(0, 10) : undefined, order: row.order, isPublished: row.isPublished }} />
    </div>
  );
}
