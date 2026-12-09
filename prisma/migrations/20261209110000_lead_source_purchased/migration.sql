-- New lead source for leads entered by hand ("Add lead" in the CRM). Adds one value to the
-- LeadSource list; nothing else changes. Safe to run more than once.
-- Run in the Supabase SQL Editor BEFORE anyone uses "Add lead" (until then it says it is not set up yet).
ALTER TYPE "LeadSource" ADD VALUE IF NOT EXISTS 'PURCHASED';
