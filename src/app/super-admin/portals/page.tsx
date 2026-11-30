import { featureLabels } from "@/lib/permissions";
import { getModule, moduleHref, portals } from "@/lib/portals/registry";

export const metadata = { title: "Portals & Modules | Snapingo" };

// A read-only map of the registry (src/lib/portals/registry.ts): which
// dropdowns and modules each portal's sidebar is built from, and what
// permission gates each one in the Sales portal.
export default function PortalsPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div>
        <h1 className="font-heading text-2xl font-bold text-ink-900">Portals &amp; Modules</h1>
        <p className="mt-1 text-sm text-ink-500">
          The sidebars are generated from one registry. To add a module, add it there and list it under the portals
          that should show it.
        </p>
      </div>

      {portals.map((portal) => (
        <section key={portal.id} className="rounded-2xl border border-ink-100 bg-white">
          <header className="border-b border-ink-100 px-5 py-4">
            <h2 className="font-heading text-lg font-bold text-ink-900">{portal.label}</h2>
            <p className="font-mono text-xs text-ink-400">{portal.basePath}</p>
          </header>
          <div className="divide-y divide-ink-100">
            {portal.groups.map((group) => (
              <div key={group.id} className="px-5 py-4">
                <p className="text-xs font-bold uppercase tracking-wider text-ink-500">
                  {group.heading ?? "Direct link"}
                </p>
                <ul className="mt-2 space-y-1.5">
                  {group.moduleIds.map((id) => {
                    const m = getModule(id);
                    const gate = m.feature
                      ? `needs “${featureLabels[m.feature]}”`
                      : m.showWhenLacks
                        ? `reference, when “${featureLabels[m.showWhenLacks]}” is off`
                        : null;
                    return (
                      <li key={id} className="flex flex-wrap items-baseline gap-x-3 text-sm">
                        <span className="font-semibold text-ink-900">{m.label}</span>
                        <span className="font-mono text-xs text-ink-400">{moduleHref(portal, m)}</span>
                        {gate && portal.id === "sales" && <span className="text-xs text-ink-500">{gate}</span>}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
