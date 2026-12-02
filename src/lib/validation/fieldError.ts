import type { ZodError } from "zod";

// Names the box a validation message is about; "Use lowercase letters..." on its
// own, under a long form, does not say which of twenty fields is wrong.
const labels: Record<string, string> = {
  id: "ID",
  slug: "Slug (URL)",
  title: "Title",
  name: "Name",
  excerpt: "Short summary",
  image: "Cover image",
  category: "Category",
  author: "Written by",
  date: "Publish date",
  readTime: "Reading time",
  content: "Content",
  tagline: "Tagline",
  overview: "Overview",
  price: "Price",
};

export function fieldError(error: ZodError): string {
  const issue = error.issues[0];
  if (!issue) return "Please check the form.";
  const field = String(issue.path[0] ?? "");
  const label = labels[field] ?? field;
  if (!label) return issue.message;
  // Zod's own wording for an empty box ("Too small...") means nothing to staff.
  if (issue.code === "too_small" && issue.origin === "string") return `${label}: please fill this in.`;
  return `${label}: ${issue.message}`;
}
