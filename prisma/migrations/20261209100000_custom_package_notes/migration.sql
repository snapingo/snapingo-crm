-- Internal notes on a quotation ("Add note" on the Customized Package page). One new
-- table; nothing existing is altered. Safe to run more than once. Run in the Supabase SQL Editor.
CREATE TABLE IF NOT EXISTS "CustomPackageNote" (
    "id" TEXT NOT NULL,
    "customPackageId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CustomPackageNote_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CustomPackageNote_customPackageId_fkey" FOREIGN KEY ("customPackageId") REFERENCES "CustomPackage"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CustomPackageNote_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "StaffUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "CustomPackageNote_customPackageId_createdAt_idx" ON "CustomPackageNote"("customPackageId", "createdAt");

-- Keep Supabase's public API away from it; let the CRM's role use it.
ALTER TABLE "CustomPackageNote" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON "CustomPackageNote" FROM anon, authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'crm_ops') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "CustomPackageNote" TO crm_ops;
  END IF;
END $$;
