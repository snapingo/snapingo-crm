import "server-only";
import { revalidatePath } from "next/cache";
import { after } from "next/server";

// The public website (snapingo.com) is a separate deployment that caches its
// pages (the homepage and blog are prerendered). Revalidating here only
// refreshes this app, so after a content edit we also ask the website to
// refresh the same page, through its secret-protected /api/revalidate route.
// Both projects hold the same REVALIDATE_SECRET. Without it (local development)
// only this app is refreshed, and a failed request is logged, never thrown: the
// edit itself has already been saved.
const WEBSITE_URL = (process.env.WEBSITE_URL?.trim() || "https://snapingo.com").replace(/\/$/, "");

export function revalidatePublic(path: string, type?: "page" | "layout") {
  revalidatePath(path, type);
  const secret = process.env.REVALIDATE_SECRET?.trim();
  if (!secret) return;
  after(async () => {
    try {
      const res = await fetch(`${WEBSITE_URL}/api/revalidate`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-revalidate-secret": secret },
        body: JSON.stringify({ paths: [{ path, type }] }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) console.error("Website refresh was refused", path, res.status);
    } catch (error) {
      console.error("Website refresh failed", path, error);
    }
  });
}
