import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireStaffFeature } from "@/lib/dal";
import { readPrivateDocument } from "@/lib/blob";

export const dynamic = "force-dynamic";

// The only way to see a payment photo: the file itself is private.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireStaffFeature("bookings");
  const { id } = await params;
  const proof = await db.paymentProof.findUnique({ where: { id } });
  if (!proof) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const result = await readPrivateDocument(proof.blobUrl);
  if (!result || result.statusCode !== 200 || !result.stream) {
    return NextResponse.json({ error: "That file is no longer available." }, { status: 404 });
  }
  // Header values must be plain characters.
  const safeName = proof.fileName.replace(/[^A-Za-z0-9._ -]/g, "_");
  return new NextResponse(result.stream, {
    headers: {
      "Content-Type": proof.contentType,
      "Content-Disposition": `inline; filename="${safeName}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
