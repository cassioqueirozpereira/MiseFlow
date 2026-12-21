-- Reversible rollback script for 0003_0004_final_conference_signatures.sql
BEGIN;
ALTER TABLE "public"."event_final_conferences" DROP COLUMN IF EXISTS "cerimonial_signature";
ALTER TABLE "public"."event_final_conferences" DROP COLUMN IF EXISTS "maitre_signature";
ALTER TABLE "public"."event_final_conferences" DROP COLUMN IF EXISTS "event_started_at";
COMMIT;
