import WorkStoryForm from "@/components/admin/cms/WorkStoryForm";

export default async function AdminNewOurWorkPage() {
  return (
    <div>
      <h1 className="font-heading text-2xl font-bold text-ink-900">Add Story</h1>
      <WorkStoryForm />
    </div>
  );
}
