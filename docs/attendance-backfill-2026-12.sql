-- One-off, owner's instruction (3 Dec 2026): everyone active is present 1 to 3 December,
-- 10:00 to 19:00 India time. Attendance is counted from check-ins after that.
-- Run once, AFTER prisma/migrations/20261203120000_attendance_rules. Existing records are left alone.
BEGIN;
INSERT INTO "Attendance" (id, "userId", "workDate", "checkInAt", "checkOutAt", "checkOutReason", "lateMinutes", method)
SELECT 'backfill-' || u.id || '-' || d::date, u.id, d::date,
       d::date + time '04:30', d::date + time '13:30',   -- stored in UTC
       'manual', 0, 'SELF_CHECK_IN'
FROM "StaffUser" u
CROSS JOIN generate_series(date '2026-12-01', date '2026-12-03', interval '1 day') AS d
WHERE u."isActive"
ON CONFLICT ("userId", "workDate") DO NOTHING;
UPDATE "AttendanceSetting" SET "trackingStartsOn" = '2026-12-01' WHERE id = 'default';
COMMIT;
