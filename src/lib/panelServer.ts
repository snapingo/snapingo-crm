import "server-only";
import { headers } from "next/headers";
import { panelFrom, type PanelBase, type PanelUser } from "@/lib/panel";

/** For Server Actions: the panel the person pressed the button in. */
export async function currentPanel(user: PanelUser): Promise<PanelBase> {
  return panelFrom((await headers()).get("referer"), user);
}
