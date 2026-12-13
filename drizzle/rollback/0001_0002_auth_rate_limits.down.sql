-- Reversible rollback script for 0001_0002_auth_rate_limits.sql
BEGIN;
DROP TABLE IF EXISTS "public"."auth_rate_limits" CASCADE;
COMMIT;
