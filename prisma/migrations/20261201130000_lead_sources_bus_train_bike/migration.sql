-- New lead sources for the mobile app's bus, train and bike-rental queries.
-- They carry the same fields a flight query does (from, to, class, dates).
-- Adding enum values is additive: existing leads and existing code are not affected.
-- (Applied by the database owner in the Supabase SQL Editor, then marked applied here.)
ALTER TYPE "LeadSource" ADD VALUE IF NOT EXISTS 'BUS_BOOKING';
ALTER TYPE "LeadSource" ADD VALUE IF NOT EXISTS 'TRAIN_BOOKING';
ALTER TYPE "LeadSource" ADD VALUE IF NOT EXISTS 'BIKE_RENTAL';
