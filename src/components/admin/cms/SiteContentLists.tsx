import Link from "next/link";
import { Pencil, Plus } from "lucide-react";
import { db } from "@/lib/db";
import DeleteButton from "@/components/admin/cms/DeleteButton";
import { deleteTeamMemberAction, deleteWorkStoryAction } from "@/lib/actions/siteContent";

const addButton = "flex items-center gap-1.5 rounded-full bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700";
const iconLink = "grid h-8 w-8 place-items-center rounded-full text-ink-400 hover:bg-brand-50 hover:text-brand-600";

function Thumb({ src, alt }: { src: string; alt: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className="h-12 w-12 rounded-xl bg-ink-50 object-cover" loading="lazy" />;
}

function Hidden() {
  return <span className="rounded-full bg-ink-100 px-2 py-0.5 text-[11px] font-semibold text-ink-500">Hidden</span>;
}

export async function TeamMembersListPage({ basePath }: { basePath: "/admin" | "/staff" }) {
  const people = await db.teamMember.findMany({ orderBy: [{ order: "asc" }, { createdAt: "asc" }] });
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-ink-900">Our Team</h1>
          <p className="mt-1 text-sm text-ink-500">
            The people shown on the website&apos;s Our Team page. Anyone on the team can add or edit here. {people.length} {people.length === 1 ? "person" : "people"}.
          </p>
        </div>
        <Link href={`${basePath}/cms/team/new`} className={addButton}>
          <Plus className="h-4 w-4" />
          Add Person
        </Link>
      </div>

      <div className="mt-6 overflow-x-auto rounded-2xl border border-ink-100 bg-white shadow-sm">
        <table className="w-full min-w-[560px] text-left text-sm">
          <tbody>
            {people.map((p) => (
              <tr key={p.id} className="border-b border-ink-50 last:border-0 hover:bg-ink-50/60">
                <td className="w-16 px-4 py-3">
                  <Thumb src={p.photo} alt={p.name} />
                </td>
                <td className="px-4 py-3">
                  <p className="font-semibold text-ink-900">
                    {p.name} {!p.isPublished && <Hidden />}
                  </p>
                  <p className="text-xs text-ink-500">{p.role}</p>
                </td>
                <td className="w-24 px-4 py-3 text-xs text-ink-500">Position {p.order}</td>
                <td className="w-24 px-4 py-3">
                  <div className="flex items-center gap-1">
                    <Link href={`${basePath}/cms/team/${p.id}/edit`} className={iconLink} aria-label={`Edit ${p.name}`}>
                      <Pencil className="h-4 w-4" />
                    </Link>
                    <DeleteButton id={p.id} action={deleteTeamMemberAction} confirmText={`Remove ${p.name} from the website?`} />
                  </div>
                </td>
              </tr>
            ))}
            {people.length === 0 && (
              <tr>
                <td className="px-4 py-10 text-center text-sm text-ink-500">Nobody added yet. Use Add Person to put the first face on the website.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const month = (d: Date) => d.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });

export async function WorkStoriesListPage({ basePath }: { basePath: "/admin" | "/staff" }) {
  const stories = await db.workStory.findMany({ orderBy: [{ order: "asc" }, { createdAt: "asc" }] });
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-ink-900">Our Work</h1>
          <p className="mt-1 text-sm text-ink-500">
            Trip stories shown on the website&apos;s Our Work page. Anyone on the team can add or edit here. {stories.length} {stories.length === 1 ? "story" : "stories"}.
          </p>
        </div>
        <Link href={`${basePath}/cms/our-work/new`} className={addButton}>
          <Plus className="h-4 w-4" />
          Add Story
        </Link>
      </div>

      <div className="mt-6 overflow-x-auto rounded-2xl border border-ink-100 bg-white shadow-sm">
        <table className="w-full min-w-[560px] text-left text-sm">
          <tbody>
            {stories.map((s) => (
              <tr key={s.id} className="border-b border-ink-50 last:border-0 hover:bg-ink-50/60">
                <td className="w-16 px-4 py-3">
                  <Thumb src={s.photo} alt={s.title} />
                </td>
                <td className="px-4 py-3">
                  <p className="font-semibold text-ink-900">
                    {s.title} {!s.isPublished && <Hidden />}
                  </p>
                  <p className="text-xs text-ink-500">{[s.destination, s.tripDate && month(s.tripDate)].filter(Boolean).join(" · ") || "No destination or date"}</p>
                </td>
                <td className="w-24 px-4 py-3 text-xs text-ink-500">Position {s.order}</td>
                <td className="w-24 px-4 py-3">
                  <div className="flex items-center gap-1">
                    <Link href={`${basePath}/cms/our-work/${s.id}/edit`} className={iconLink} aria-label={`Edit ${s.title}`}>
                      <Pencil className="h-4 w-4" />
                    </Link>
                    <DeleteButton id={s.id} action={deleteWorkStoryAction} confirmText={`Remove "${s.title}" from the website?`} />
                  </div>
                </td>
              </tr>
            ))}
            {stories.length === 0 && (
              <tr>
                <td className="px-4 py-10 text-center text-sm text-ink-500">No stories yet. Use Add Story to share a trip you arranged.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
