-- One-time links for choosing a password (forgot password, welcome email).
-- A new table only; nothing existing is altered. Row Level Security is switched
-- on so Supabase's public API cannot read it; the app connects with a role that
-- bypasses RLS, so it is unaffected.

-- CreateTable
CREATE TABLE "PasswordResetToken" (
    "id" TEXT NOT NULL,
    "staffUserId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "purpose" TEXT NOT NULL DEFAULT 'reset',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "requestedIp" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PasswordResetToken_tokenHash_key" ON "PasswordResetToken"("tokenHash");

-- CreateIndex
CREATE INDEX "PasswordResetToken_staffUserId_createdAt_idx" ON "PasswordResetToken"("staffUserId", "createdAt");

-- CreateIndex
CREATE INDEX "PasswordResetToken_requestedIp_createdAt_idx" ON "PasswordResetToken"("requestedIp", "createdAt");

-- AddForeignKey
ALTER TABLE "PasswordResetToken" ADD CONSTRAINT "PasswordResetToken_staffUserId_fkey" FOREIGN KEY ("staffUserId") REFERENCES "StaffUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Keep the Data API away from it
ALTER TABLE "PasswordResetToken" ENABLE ROW LEVEL SECURITY;
