import type { StaffFeature } from "@/lib/permissions";
import type { PanelNavSection } from "@/components/admin/PanelShell";
import { iconMap } from "./icons";
import { getModule, moduleHref } from "./registry";
import type { BadgeKey, Portal } from "./types";

export type BuildNavOptions = {
  /** Whether the signed-in user holds a Sales-portal feature. Admins pass () => true. */
  can?: (feature: StaffFeature) => boolean;
  badges?: Partial<Record<BadgeKey, number>>;
  /** Module ids to leave out for this account. */
  hide?: readonly string[];
};

// Turns a portal's registry entry into the sections PanelNav renders. A
// dropdown whose modules are all hidden for this user is dropped entirely,
// exactly as the hard-coded layouts did.
export function buildNav(portal: Portal, { can = () => true, badges = {}, hide = [] }: BuildNavOptions = {}): PanelNavSection[] {
  const sections: PanelNavSection[] = [];

  for (const group of portal.groups) {
    const items = group.moduleIds
      .filter((id) => !hide.includes(id))
      .map(getModule)
      .filter((m) => (m.feature ? can(m.feature) : true) && (m.showWhenLacks ? !can(m.showWhenLacks) : true))
      .map((m) => {
        const Icon = iconMap[m.icon];
        return {
          href: moduleHref(portal, m),
          label: m.label,
          icon: <Icon className="h-full w-full" />,
          ...(m.badge ? { badge: badges[m.badge] } : {}),
        };
      });
    if (items.length === 0) continue;
    sections.push(group.heading ? { heading: group.heading, items } : { items });
  }

  return sections;
}
