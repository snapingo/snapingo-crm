-- How warm a lead is (HOT, WARM or COLD) and when they expect to book.
-- Optional columns: existing leads keep working, and the website ignores columns it does not know.
-- (Applied by the database owner in the Supabase SQL Editor, then marked applied here.)
ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "intent" TEXT;
ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "expectedBookingDate" DATE;
