"use server";

import { currentPanel } from "@/lib/panelServer";
import { revalidatePath } from "next/cache";
import { revalidatePublic } from "@/lib/websiteRefresh";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireStaffFeature } from "@/lib/dal";
import { serviceCategoriesSchema, trustLogosSchema, uspsSchema } from "@/lib/validation/homepage";
import { audit } from "@/lib/audit";

export type FormState = { error: string } | undefined;


function parseRows(formData: FormData): unknown {
  try {
    return JSON.parse(String(formData.get("items") ?? "[]"));
  } catch {
    return [];
  }
}

export async function saveServiceCategoriesAction(_prevState: FormState, formData: FormData): Promise<FormState> {
  const session = await requireStaffFeature("contentEdit");
  const parsed = serviceCategoriesSchema.safeParse(parseRows(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form." };

  await db.$transaction([
    db.serviceCategory.deleteMany({}),
    db.serviceCategory.createMany({ data: parsed.data.map((row, i) => ({ ...row, order: i })) }),
  ]);

  await audit(session, { action: "homepage.service-categories", entity: "homepage", summary: "Edited the homepage categories" });
  revalidatePath("/admin/cms/service-categories");
  revalidatePath("/staff/cms/service-categories");
  await revalidatePublic("/");
  redirect(`${await currentPanel(session)}/cms/service-categories`);
}

export async function saveTrustLogosAction(_prevState: FormState, formData: FormData): Promise<FormState> {
  const session = await requireStaffFeature("contentEdit");
  const parsed = trustLogosSchema.safeParse(parseRows(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form." };

  await db.$transaction([
    db.trustLogo.deleteMany({}),
    db.trustLogo.createMany({ data: parsed.data.map((row, i) => ({ ...row, order: i })) }),
  ]);

  await audit(session, { action: "homepage.trust-logos", entity: "homepage", summary: "Edited the trust logos" });
  revalidatePath("/admin/cms/trust-logos");
  revalidatePath("/staff/cms/trust-logos");
  await revalidatePublic("/");
  redirect(`${await currentPanel(session)}/cms/trust-logos`);
}

export async function saveUspsAction(_prevState: FormState, formData: FormData): Promise<FormState> {
  const session = await requireStaffFeature("contentEdit");
  const parsed = uspsSchema.safeParse(parseRows(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form." };

  await db.$transaction([
    db.usp.deleteMany({}),
    db.usp.createMany({ data: parsed.data.map((row, i) => ({ ...row, order: i })) }),
  ]);

  await audit(session, { action: "homepage.usps", entity: "homepage", summary: "Edited the Why Choose Us cards" });
  revalidatePath("/admin/cms/usps");
  revalidatePath("/staff/cms/usps");
  await revalidatePublic("/");
  redirect(`${await currentPanel(session)}/cms/usps`);
}
