-- Super Admin flag. An ADMIN account with this set may also open the
-- /super-admin portal. NOT NULL with a default of false, so every existing
-- account is unchanged (nobody is a Super Admin until someone is promoted by
-- hand) and the older website client, which doesn't know the column, keeps
-- inserting and reading StaffUser rows exactly as before.

-- AlterTable
ALTER TABLE "StaffUser" ADD COLUMN "isSuperAdmin" BOOLEAN NOT NULL DEFAULT false;
