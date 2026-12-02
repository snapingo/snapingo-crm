// Which panel a person is working in. Saving something must bring them back to
// that panel, not to whichever one their role would open by default.

export type PanelBase = "/admin" | "/staff" | "/super-admin";
export type PanelUser = { role: "ADMIN" | "STAFF"; superAdmin?: boolean };

/** Where someone lands after signing in. */
export function homePanel(user: PanelUser): PanelBase {
  if (user.role !== "ADMIN") return "/staff";
  return user.superAdmin ? "/super-admin" : "/admin";
}

/**
 * The panel of the page a form was sent from, if this account may be there;
 * otherwise the account's own home. The referring URL comes from the browser,
 * so it only ever chooses between panels the account can open anyway.
 */
export function panelFrom(referer: string | null | undefined, user: PanelUser): PanelBase {
  let first = "";
  try {
    first = referer ? `/${new URL(referer).pathname.split("/")[1]}` : "";
  } catch {
    first = "";
  }
  if (first === "/staff") return "/staff";
  if (first === "/admin" && user.role === "ADMIN") return "/admin";
  if (first === "/super-admin" && user.role === "ADMIN" && user.superAdmin) return "/super-admin";
  return homePanel(user);
}
