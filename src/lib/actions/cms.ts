"use server";

import { currentPanel } from "@/lib/panelServer";
import { revalidatePath } from "next/cache";
import { revalidatePublic } from "@/lib/websiteRefresh";
import { audit } from "@/lib/audit";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireStaffFeature } from "@/lib/dal";
import { formatDuration } from "@/lib/durationHelpers";
import { slugify, uniqueSlug } from "@/lib/slug";
import { fieldError } from "@/lib/validation/fieldError";
import { withNewPackageCode } from "@/lib/packageCodeServer";
import {
  packageSchema,
  destinationSchema,
  serviceSchema,
  blogPostSchema,
  hotelSchema,
  flightSchema,
  faqItemSchema,
} from "@/lib/validation/cms";

export type FormState = { error: string } | undefined;

// Packages: Admin + Social Media Executive + Digital Marketing (packagesEdit).
async function requirePackageEditor() {
  return requireStaffFeature("packagesEdit");
}

// Destinations: Admin + Social Media Executive + Digital Marketing (destinationsEdit).
async function requireDestinationEditor() {
  return requireStaffFeature("destinationsEdit");
}

// Services/FAQ/Homepage Categories/Trust Logos/USPs: Admin + Digital Marketing (contentEdit).
async function requireContentEditor() {
  return requireStaffFeature("contentEdit");
}

// Blog: Admin + Social Media Executive + Digital Marketing (blogEdit).
async function requireBlogEditor() {
  return requireStaffFeature("blogEdit");
}

// Hotels: Admin + Social Media Executive + Digital Marketing (hotelsEdit).
async function requireHotelEditor() {
  return requireStaffFeature("hotelsEdit");
}

// Flights: Admin + Social Media Executive + Digital Marketing (flightsEdit).
async function requireFlightEditor() {
  return requireStaffFeature("flightsEdit");
}


// IDs that become part of a web address: "Goa Trip 2026" is saved as
// "goa-trip-2026" instead of being refused. Only for new records - an existing
// ID must stay exactly as stored.
function tidyUrlId(formData: FormData, field: string, fallback?: string) {
  const typed = String(formData.get(field) ?? "").trim();
  const source = typed || (fallback ? String(formData.get(fallback) ?? "") : "");
  formData.set(field, slugify(source));
}

function parse(formData: FormData) {
  const raw = Object.fromEntries(formData.entries());
  return { ...raw, categories: formData.getAll("categories"), inclusions: formData.getAll("inclusions") };
}

// ---------------------------------------------------------------------------
// Packages
// ---------------------------------------------------------------------------

export async function savePackageAction(isNew: boolean, _prevState: FormState, formData: FormData): Promise<FormState> {
  const session = await requirePackageEditor();
  const parsed = packageSchema.safeParse(parse(formData));
  if (!parsed.success) return { error: fieldError(parsed.error) };

  const {
    id: postedId,
    itinerary,
    destinationSlug,
    durationNights,
    durationDays,
    inclusions,
    badge,
    ...data
  } = parsed.data;

  if (durationDays < durationNights) {
    return { error: "A package can't have more nights than days - check the duration." };
  }

  // The destination dropdown posts a slug; the display name comes from the
  // Destination row so the two can't disagree. A slug with no row means the
  // destination was deleted between the form loading and being submitted.
  const destination = await db.destination.findUnique({
    where: { slug: destinationSlug },
    select: { name: true, type: true },
  });
  if (!destination) return { error: "Choose a destination from the list." };

  // The form only offers destinations matching the chosen type, but a Server
  // Action is a plain POST - so the pairing is checked here too, where it
  // actually matters.
  if (destination.type !== data.type) {
    return {
      error: `${destination.name} is a ${destination.type} destination - it can't be used on a ${data.type} package.`,
    };
  }

  // Inclusions and badges are admin-editable master data, so "what's valid"
  // only exists in the database - re-checking here stops a hand-crafted POST
  // from writing a slug that no option list contains (Server Actions are
  // reachable directly, not just through this form).
  const allowed = await db.masterOption.findMany({
    where: { list: { in: ["PACKAGE_INCLUSION", "PACKAGE_BADGE"] } },
    select: { list: true, value: true },
  });
  const allowedInclusions = new Set(allowed.filter((o) => o.list === "PACKAGE_INCLUSION").map((o) => o.value));
  const allowedBadges = new Set(allowed.filter((o) => o.list === "PACKAGE_BADGE").map((o) => o.value));

  const unknownInclusion = inclusions.find((value) => !allowedInclusions.has(value));
  if (unknownInclusion) return { error: `"${unknownInclusion}" is not an inclusion option.` };
  if (badge && !allowedBadges.has(badge)) return { error: `"${badge}" is not a badge option.` };

  // New packages derive their id (and therefore their public URL) from the
  // title; edits keep the id they already have, since changing it would break
  // every link to the package that exists in the wild.
  const id = isNew
    ? await uniqueSlug(slugify(data.title), async (candidate) =>
        Boolean(await db.package.findUnique({ where: { id: candidate }, select: { id: true } }))
      )
    : postedId;
  if (!id) return { error: "This package is missing its ID - reopen it from the packages list." };

  const shared = {
    ...data,
    destinationSlug,
    destination: destination.name,
    durationNights,
    durationDays,
    duration: formatDuration({ nights: durationNights, days: durationDays }),
    inclusions,
    badge,
  };

  if (isNew) {
    // The sequential staff-facing number is issued here, not posted by the
    // form - the form only previews what it will be.
    await withNewPackageCode((code) =>
      db.package.create({ data: { id, code, ...shared, itinerary: { create: itinerary } } })
    );
  } else {
    await db.package.update({
      where: { id },
      data: { ...shared, itinerary: { deleteMany: {}, create: itinerary } },
    });
  }

  await audit(session, { action: "package.save", entity: "package", entityId: id, summary: `${isNew ? "Created" : "Edited"} the package ${id}` });
  revalidatePath("/admin/cms/packages");
  revalidatePath("/staff/cms/packages");
  await revalidatePublic("/packages");
  await revalidatePublic(`/packages/${id}`);
  redirect(`${await currentPanel(session)}/cms/packages`);
}

export async function deletePackageAction(id: string): Promise<void> {
  const session = await requirePackageEditor();
  await db.package.delete({ where: { id } });
  await audit(session, { action: "package.delete", entity: "package", entityId: id, summary: `Deleted the package ${id}` });
  revalidatePath("/admin/cms/packages");
  revalidatePath("/staff/cms/packages");
  await revalidatePublic("/packages");
}

// ---------------------------------------------------------------------------
// Destinations
// ---------------------------------------------------------------------------

export async function saveDestinationAction(isNew: boolean, _prevState: FormState, formData: FormData): Promise<FormState> {
  const session = await requireDestinationEditor();
  if (isNew) tidyUrlId(formData, "slug", "name");
  const parsed = destinationSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: fieldError(parsed.error) };
  const { slug, highlights, ...data } = parsed.data;

  if (isNew) {
    const existing = await db.destination.findUnique({ where: { slug } });
    if (existing) return { error: "A destination with this slug already exists." };
    await db.destination.create({ data: { slug, ...data, highlights: { create: highlights } } });
  } else {
    await db.destination.update({
      where: { slug },
      data: { ...data, highlights: { deleteMany: {}, create: highlights } },
    });
  }

  await audit(session, { action: "destination.save", entity: "destination", entityId: slug, summary: `${isNew ? "Created" : "Edited"} the destination ${slug}` });
  revalidatePath("/admin/cms/destinations");
  revalidatePath("/staff/cms/destinations");
  await revalidatePublic("/destinations");
  await revalidatePublic(`/destinations/${slug}`);
  redirect(`${await currentPanel(session)}/cms/destinations`);
}

export async function deleteDestinationAction(slug: string): Promise<void> {
  const session = await requireDestinationEditor();
  await db.destination.delete({ where: { slug } });
  await audit(session, { action: "destination.delete", entity: "destination", entityId: slug, summary: `Deleted the destination ${slug}` });
  revalidatePath("/admin/cms/destinations");
  revalidatePath("/staff/cms/destinations");
  await revalidatePublic("/destinations");
}

// ---------------------------------------------------------------------------
// Services
// ---------------------------------------------------------------------------

export async function saveServiceAction(isNew: boolean, _prevState: FormState, formData: FormData): Promise<FormState> {
  const session = await requireContentEditor();
  const parsed = serviceSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: fieldError(parsed.error) };
  const { slug, highlights, ...data } = parsed.data;

  if (isNew) {
    const existing = await db.service.findUnique({ where: { slug } });
    if (existing) return { error: "A service with this slug already exists." };
    await db.service.create({ data: { slug, ...data, highlights: { create: highlights } } });
  } else {
    await db.service.update({
      where: { slug },
      data: { ...data, highlights: { deleteMany: {}, create: highlights } },
    });
  }

  await audit(session, { action: "service.save", entity: "service", entityId: slug, summary: `${isNew ? "Created" : "Edited"} the service ${slug}` });
  revalidatePath("/admin/cms/services");
  revalidatePath("/staff/cms/services");
  await revalidatePublic("/services");
  await revalidatePublic(`/services/${slug}`);
  redirect(`${await currentPanel(session)}/cms/services`);
}

// ---------------------------------------------------------------------------
// Blog
// ---------------------------------------------------------------------------

export async function saveBlogPostAction(isNew: boolean, _prevState: FormState, formData: FormData): Promise<FormState> {
  const session = await requireBlogEditor();
  // A new post may leave the Post ID empty: it is then made from the title.
  if (isNew && !String(formData.get("id") ?? "").trim()) {
    const base = slugify(String(formData.get("title") ?? ""));
    if (base) {
      const free = await uniqueSlug(base, async (c) => Boolean(await db.blogPost.findUnique({ where: { id: c }, select: { id: true } })));
      formData.set("id", free);
    }
  } else if (isNew) tidyUrlId(formData, "id");
  const parsed = blogPostSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: fieldError(parsed.error) };
  const { id, content, ...data } = parsed.data;

  if (isNew) {
    const existing = await db.blogPost.findUnique({ where: { id } });
    if (existing) return { error: "A blog post with this ID already exists." };
    await db.blogPost.create({ data: { id, ...data, content: { create: content } } });
  } else {
    await db.blogPost.update({
      where: { id },
      data: { ...data, content: { deleteMany: {}, create: content } },
    });
  }

  await audit(session, { action: "blog.save", entity: "blog", entityId: id, summary: `${isNew ? "Created" : "Edited"} the blog post ${id}` });
  revalidatePath("/admin/cms/blog");
  revalidatePath("/staff/cms/blog");
  await revalidatePublic("/blog");
  await revalidatePublic(`/blog/${id}`);
  redirect(`${await currentPanel(session)}/cms/blog`);
}

export async function deleteBlogPostAction(id: string): Promise<void> {
  const session = await requireBlogEditor();
  await db.blogPost.delete({ where: { id } });
  await audit(session, { action: "blog.delete", entity: "blog", entityId: id, summary: `Deleted the blog post ${id}` });
  revalidatePath("/admin/cms/blog");
  revalidatePath("/staff/cms/blog");
  await revalidatePublic("/blog");
}

// ---------------------------------------------------------------------------
// Hotels
// ---------------------------------------------------------------------------

export async function saveHotelAction(isNew: boolean, _prevState: FormState, formData: FormData): Promise<FormState> {
  const session = await requireHotelEditor();
  if (isNew) tidyUrlId(formData, "id", "name");
  const parsed = hotelSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: fieldError(parsed.error) };
  const { id, ...data } = parsed.data;

  if (isNew) {
    const existing = await db.hotel.findUnique({ where: { id } });
    if (existing) return { error: "A hotel with this ID already exists." };
    await db.hotel.create({ data: { id, ...data } });
  } else {
    await db.hotel.update({ where: { id }, data });
  }

  await audit(session, { action: "hotel.save", entity: "hotel", entityId: id, summary: `${isNew ? "Created" : "Edited"} the hotel ${id}` });
  revalidatePath("/admin/cms/hotels");
  revalidatePath("/staff/cms/hotels");
  revalidatePath("/staff/hotels");
  redirect(`${await currentPanel(session)}/cms/hotels`);
}

export async function deleteHotelAction(id: string): Promise<void> {
  const session = await requireHotelEditor();
  await db.hotel.delete({ where: { id } });
  await audit(session, { action: "hotel.delete", entity: "hotel", entityId: id, summary: `Deleted the hotel ${id}` });
  revalidatePath("/admin/cms/hotels");
  revalidatePath("/staff/cms/hotels");
  revalidatePath("/staff/hotels");
}

// ---------------------------------------------------------------------------
// Flights
// ---------------------------------------------------------------------------

export async function saveFlightAction(isNew: boolean, _prevState: FormState, formData: FormData): Promise<FormState> {
  const session = await requireFlightEditor();
  if (isNew) tidyUrlId(formData, "id");
  const parsed = flightSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: fieldError(parsed.error) };
  const { id, ...data } = parsed.data;

  if (isNew) {
    const existing = await db.flight.findUnique({ where: { id } });
    if (existing) return { error: "A flight with this ID already exists." };
    await db.flight.create({ data: { id, ...data } });
  } else {
    await db.flight.update({ where: { id }, data });
  }

  await audit(session, { action: "flight.save", entity: "flight", entityId: id, summary: `${isNew ? "Created" : "Edited"} the flight ${id}` });
  revalidatePath("/admin/cms/flights");
  revalidatePath("/staff/cms/flights");
  revalidatePath("/staff/flights");
  redirect(`${await currentPanel(session)}/cms/flights`);
}

export async function deleteFlightAction(id: string): Promise<void> {
  const session = await requireFlightEditor();
  await db.flight.delete({ where: { id } });
  await audit(session, { action: "flight.delete", entity: "flight", entityId: id, summary: `Deleted the flight ${id}` });
  revalidatePath("/admin/cms/flights");
  revalidatePath("/staff/cms/flights");
  revalidatePath("/staff/flights");
}

// ---------------------------------------------------------------------------
// FAQ
// ---------------------------------------------------------------------------

export async function addFaqItemAction(formData: FormData): Promise<void> {
  const session = await requireContentEditor();
  const parsed = faqItemSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return;
  const count = await db.faqItem.count({ where: { categoryId: parsed.data.categoryId } });
  await db.faqItem.create({ data: { ...parsed.data, order: count } });
  await audit(session, { action: "faq.add", entity: "faq", summary: "Added a FAQ question" });
  revalidatePath("/admin/cms/faq");
  revalidatePath("/staff/cms/faq");
  await revalidatePublic("/faq");
}

export async function deleteFaqItemAction(id: string): Promise<void> {
  const session = await requireContentEditor();
  await db.faqItem.delete({ where: { id } });
  await audit(session, { action: "faq.delete", entity: "faq", entityId: id, summary: "Deleted a FAQ question" });
  revalidatePath("/admin/cms/faq");
  revalidatePath("/staff/cms/faq");
  await revalidatePublic("/faq");
}

export async function addFaqCategoryAction(formData: FormData): Promise<void> {
  const session = await requireContentEditor();
  const category = String(formData.get("category") ?? "").trim();
  if (!category) return;
  const count = await db.faqCategory.count();
  await db.faqCategory.create({ data: { category, order: count } });
  await audit(session, { action: "faq.category", entity: "faq", summary: `Added the FAQ category ${category}` });
  revalidatePath("/admin/cms/faq");
  revalidatePath("/staff/cms/faq");
  await revalidatePublic("/faq");
}
