-- One-off, owner's instruction (9 Dec 2026): Harsh becomes a Super Admin, because he approves
-- leads and payments. Run once in the Supabase SQL Editor. Changes one row, by e-mail.
--
-- Effect: Harsh signs in at /admin/login and lands in the Super Admin portal. His current
-- sign-in stops working (the role changed), so he signs in again. His job role is left as it
-- was, so this can be undone with:
--   UPDATE "StaffUser" SET role = 'STAFF', "isSuperAdmin" = false WHERE email = 'harsh@snapingo.com';
-- Leads already assigned to him stay assigned to him.
-- Super Admins are not listed in team attendance or payroll (same as the other Super Admins).
BEGIN;
UPDATE "StaffUser"
SET role = 'ADMIN', "isSuperAdmin" = true
WHERE email = 'harsh@snapingo.com' AND "isActive"
RETURNING name, email, role, "isSuperAdmin";
-- The result must show exactly one row (Harsh, ADMIN, true). If it shows none, nothing changed.
COMMIT;
