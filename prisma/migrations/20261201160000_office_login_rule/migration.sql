-- Whether staff must sign in from the office. Off by default: nothing changes until a Super Admin switches it on.
ALTER TABLE "AttendanceSetting" ADD COLUMN "requireOfficeLogin" BOOLEAN NOT NULL DEFAULT false;
