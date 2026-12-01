import "server-only";
import { revalidatePath } from "next/cache";
import { reportError } from "@/lib/logger";

// The public website (snapingo.com) is a separate deployment that caches its
// pages (the homepage and blog are prerendered). Revalidating here only
// refreshes this app, so after a content edit we also ask the website to
// refresh the same page, through its secret-protected /api/revalidate route.
// Both projects hold the same REVALIDATE_SECRET.
//
// The request is awaited (a few hundred milliseconds) instead of being left to
// run in the background: a server action that ends in redirect() does not
// reliably let background work finish. Without the secret (local development)
// only this app is refreshed. A failed request is logged, never thrown: the
// edit itself has already been saved.
const WEBSITE_URL = (process.env.WEBSITE_URL?.trim() || "https://snapingo.com").replace(/\/$/, "");

export async function revalidatePublic(path: string, type?: "page" | "layout"): Promise<void> {
  revalidatePath(path, type);
  const secret = process.env.REVALIDATE_SECRET?.trim();
  if (!secret) return;
  try {
    const res = await fetch(`${WEBSITE_URL}/api/revalidate`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-revalidate-secret": secret },
      body: JSON.stringify({ paths: [{ path, type }] }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) reportError("Website refresh was refused", undefined, { path, status: res.status });
  } catch (error) {
    reportError("Website refresh failed", error, { path });
  }
}
