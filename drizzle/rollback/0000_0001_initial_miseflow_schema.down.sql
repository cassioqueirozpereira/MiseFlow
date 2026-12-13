-- Reversible rollback script for 0000_0001_initial_miseflow_schema.sql
-- Destructive operation: removes all tables and enum types created by the initial migration.
-- Execute only with explicit confirmation and backup.

BEGIN;

-- 1. Operational Sheets, Events, Variables & Snapshots (leaf/dependent tables first)
DROP TABLE IF EXISTS "public"."event_audit_logs" CASCADE;
DROP TABLE IF EXISTS "public"."event_final_conferences" CASCADE;
DROP TABLE IF EXISTS "public"."event_waiter_drinks" CASCADE;
DROP TABLE IF EXISTS "public"."event_waiter_setups" CASCADE;
DROP TABLE IF EXISTS "public"."event_tableware_items" CASCADE;
DROP TABLE IF EXISTS "public"."event_hortifruti_items" CASCADE;
DROP TABLE IF EXISTS "public"."event_cold_items" CASCADE;
DROP TABLE IF EXISTS "public"."event_dry_items" CASCADE;
DROP TABLE IF EXISTS "public"."event_meat_items" CASCADE;
DROP TABLE IF EXISTS "public"."event_production_items" CASCADE;
DROP TABLE IF EXISTS "public"."event_variables" CASCADE;
DROP TABLE IF EXISTS "public"."event_menu_selections" CASCADE;
DROP TABLE IF EXISTS "public"."event_contract_snapshots" CASCADE;
DROP TABLE IF EXISTS "public"."events" CASCADE;
DROP TABLE IF EXISTS "public"."clients" CASCADE;

-- 2. Packages & Menus
DROP TABLE IF EXISTS "public"."package_rule_dishes" CASCADE;
DROP TABLE IF EXISTS "public"."package_category_rules" CASCADE;
DROP TABLE IF EXISTS "public"."menu_packages" CASCADE;
DROP TABLE IF EXISTS "public"."dish_meats" CASCADE;
DROP TABLE IF EXISTS "public"."dish_products" CASCADE;
DROP TABLE IF EXISTS "public"."dish_preparations" CASCADE;
DROP TABLE IF EXISTS "public"."dishes" CASCADE;

-- 3. Catalogs & Settings
DROP TABLE IF EXISTS "public"."preparation_meat_links" CASCADE;
DROP TABLE IF EXISTS "public"."preparation_product_links" CASCADE;
DROP TABLE IF EXISTS "public"."preparation_ingredients" CASCADE;
DROP TABLE IF EXISTS "public"."preparations" CASCADE;
DROP TABLE IF EXISTS "public"."meat_cuts" CASCADE;
DROP TABLE IF EXISTS "public"."products" CASCADE;
DROP TABLE IF EXISTS "public"."standard_notes" CASCADE;
DROP TABLE IF EXISTS "public"."safety_margins" CASCADE;
DROP TABLE IF EXISTS "public"."event_types" CASCADE;
DROP TABLE IF EXISTS "public"."event_periods" CASCADE;
DROP TABLE IF EXISTS "public"."climate_conditions" CASCADE;
DROP TABLE IF EXISTS "public"."public_profiles" CASCADE;
DROP TABLE IF EXISTS "public"."units" CASCADE;

-- 4. Authentication & Multi-Tenant Foundation
DROP TABLE IF EXISTS "public"."sessions" CASCADE;
DROP TABLE IF EXISTS "public"."user_invitations" CASCADE;
DROP TABLE IF EXISTS "public"."users" CASCADE;
DROP TABLE IF EXISTS "public"."tenants" CASCADE;

-- 5. Custom PostgreSQL Enums
DROP TYPE IF EXISTS "public"."tableware_category" CASCADE;
DROP TYPE IF EXISTS "public"."sheet_item_status" CASCADE;
DROP TYPE IF EXISTS "public"."event_status" CASCADE;
DROP TYPE IF EXISTS "public"."dry_section" CASCADE;
DROP TYPE IF EXISTS "public"."cold_section" CASCADE;
DROP TYPE IF EXISTS "public"."audit_action" CASCADE;
DROP TYPE IF EXISTS "public"."dish_course_category" CASCADE;
DROP TYPE IF EXISTS "public"."unit_group" CASCADE;
DROP TYPE IF EXISTS "public"."quantity_status" CASCADE;
DROP TYPE IF EXISTS "public"."product_category" CASCADE;
DROP TYPE IF EXISTS "public"."preparation_category" CASCADE;
DROP TYPE IF EXISTS "public"."note_module" CASCADE;
DROP TYPE IF EXISTS "public"."user_role" CASCADE;

COMMIT;
