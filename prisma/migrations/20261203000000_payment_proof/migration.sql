-- Payment proof photos and their approval. One new table; nothing existing is
-- altered. Safe to run more than once. Run in the Supabase SQL Editor.
CREATE TABLE IF NOT EXISTS "PaymentProof" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "blobUrl" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "rejectReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PaymentProof_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "PaymentProof_paymentId_key" ON "PaymentProof"("paymentId");
CREATE INDEX IF NOT EXISTS "PaymentProof_bookingId_idx" ON "PaymentProof"("bookingId");
CREATE INDEX IF NOT EXISTS "PaymentProof_status_createdAt_idx" ON "PaymentProof"("status", "createdAt");

-- Keep Supabase's public API away from it; let the CRM's role use it.
ALTER TABLE "PaymentProof" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON "PaymentProof" FROM anon, authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'crm_ops') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "PaymentProof" TO crm_ops;
  END IF;
END $$;
