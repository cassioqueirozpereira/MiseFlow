-- Reversible rollback script for 0002_0003_waiter_drinks_manual_override.sql
BEGIN;
ALTER TABLE "public"."event_waiter_drinks" DROP COLUMN IF EXISTS "is_manual_override";
COMMIT;
