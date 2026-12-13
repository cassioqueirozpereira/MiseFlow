CREATE TYPE "public"."user_role" AS ENUM('admin', 'chef', 'operational');--> statement-breakpoint
CREATE TYPE "public"."note_module" AS ENUM('geral', 'producao', 'carnes', 'seco', 'camara_fria', 'loucas', 'montagem', 'conferencia_final');--> statement-breakpoint
CREATE TYPE "public"."preparation_category" AS ENUM('cortes', 'molhos', 'pates', 'terrines', 'saladas', 'acompanhamentos', 'massas', 'finger_food', 'sobremesas', 'antepastos', 'outros');--> statement-breakpoint
CREATE TYPE "public"."product_category" AS ENUM('insumos_secos', 'insumos_refrigerados', 'carnes', 'bebidas', 'hortifruti', 'limpeza', 'utensilios', 'loucas', 'acessorios', 'outros');--> statement-breakpoint
CREATE TYPE "public"."quantity_status" AS ENUM('pending', 'fixed', 'calculated');--> statement-breakpoint
CREATE TYPE "public"."unit_group" AS ENUM('weight', 'volume', 'count', 'container', 'portion');--> statement-breakpoint
CREATE TYPE "public"."dish_course_category" AS ENUM('recepcao', 'entradas_volantes', 'mesa_antepastos', 'finger_food', 'saladas', 'bovina', 'aves', 'suino', 'aves_ou_suino', 'peixe', 'massas', 'acompanhamentos', 'sobremesa', 'lanche_madrugada', 'mesa_cafe', 'bebidas_nao_alcoolicas', 'enxoval_opcional');--> statement-breakpoint
CREATE TYPE "public"."audit_action" AS ENUM('evento_criado', 'evento_atualizado', 'cardapio_atualizado', 'troca_entre_pacotes', 'fichas_regeneradas', 'status_alterado', 'conferencia_atualizada');--> statement-breakpoint
CREATE TYPE "public"."cold_section" AS ENUM('insumos_umidos', 'bebidas', 'gelo');--> statement-breakpoint
CREATE TYPE "public"."dry_section" AS ENUM('insumos_secos', 'acessorios', 'esporadicos');--> statement-breakpoint
CREATE TYPE "public"."event_status" AS ENUM('rascunho', 'confirmado', 'em_preparacao', 'finalizado', 'cancelado');--> statement-breakpoint
CREATE TYPE "public"."sheet_item_status" AS ENUM('pendente', 'em_andamento', 'concluido');--> statement-breakpoint
CREATE TYPE "public"."tableware_category" AS ENUM('mesa_posta', 'cafe', 'doces_bolo', 'buffet', 'limpeza', 'material_salao', 'finger_food', 'outros');--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"user_id" text NOT NULL,
	"token_hash" text NOT NULL,
	"user_agent" text,
	"expires_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tenants" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"default_timezone" text DEFAULT 'America/Sao_Paulo' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_invitations" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"email" text NOT NULL,
	"role" "user_role" DEFAULT 'operational' NOT NULL,
	"token_hash" text NOT NULL,
	"invited_by_user_id" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" "user_role" DEFAULT 'operational' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"last_login_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "climate_conditions" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"future_impact_key" text,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_periods" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_types" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"name" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "meat_cuts" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"name" text NOT NULL,
	"product_id" text NOT NULL,
	"default_unit_id" text NOT NULL,
	"unit_label" text NOT NULL,
	"default_temperar" boolean DEFAULT false NOT NULL,
	"default_levar_grelhado" boolean DEFAULT false NOT NULL,
	"default_levar_reserva" boolean DEFAULT false NOT NULL,
	"notes" text,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "preparation_ingredients" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"preparation_id" text NOT NULL,
	"product_id" text NOT NULL,
	"unit_id" text NOT NULL,
	"quantity_status" "quantity_status" DEFAULT 'pending' NOT NULL,
	"quantity_amount" double precision,
	"quantity_reason" text,
	"notes" text
);
--> statement-breakpoint
CREATE TABLE "preparation_meat_links" (
	"tenant_id" text NOT NULL,
	"preparation_id" text NOT NULL,
	"meat_cut_id" text NOT NULL,
	CONSTRAINT "preparation_meat_links_preparation_id_meat_cut_id_pk" PRIMARY KEY("preparation_id","meat_cut_id")
);
--> statement-breakpoint
CREATE TABLE "preparation_product_links" (
	"tenant_id" text NOT NULL,
	"preparation_id" text NOT NULL,
	"product_id" text NOT NULL,
	CONSTRAINT "preparation_product_links_preparation_id_product_id_pk" PRIMARY KEY("preparation_id","product_id")
);
--> statement-breakpoint
CREATE TABLE "preparations" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"name" text NOT NULL,
	"category" "preparation_category" NOT NULL,
	"default_unit_id" text NOT NULL,
	"requires_pan_type" text,
	"context_placeholder" text,
	"yield_amount" double precision,
	"yield_unit_id" text,
	"yield_notes" text,
	"notes" text,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"name" text NOT NULL,
	"category" "product_category" NOT NULL,
	"subcategory" text,
	"default_unit_id" text NOT NULL,
	"portion_spec" text,
	"variant_options" jsonb,
	"sheet_tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"notes" text,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "public_profiles" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"future_impact_key" text,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "safety_margins" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"name" text NOT NULL,
	"percentage" double precision NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"description" text,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "standard_notes" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"module" "note_module" NOT NULL,
	"title" text NOT NULL,
	"content" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "units" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"code" text NOT NULL,
	"label" text NOT NULL,
	"plural_label" text NOT NULL,
	"group" "unit_group" NOT NULL,
	"base_unit_code" text,
	"conversion_factor_to_base" double precision,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dish_meats" (
	"tenant_id" text NOT NULL,
	"dish_id" text NOT NULL,
	"meat_cut_id" text NOT NULL,
	CONSTRAINT "dish_meats_dish_id_meat_cut_id_pk" PRIMARY KEY("dish_id","meat_cut_id")
);
--> statement-breakpoint
CREATE TABLE "dish_preparations" (
	"tenant_id" text NOT NULL,
	"dish_id" text NOT NULL,
	"preparation_id" text NOT NULL,
	CONSTRAINT "dish_preparations_dish_id_preparation_id_pk" PRIMARY KEY("dish_id","preparation_id")
);
--> statement-breakpoint
CREATE TABLE "dish_products" (
	"tenant_id" text NOT NULL,
	"dish_id" text NOT NULL,
	"product_id" text NOT NULL,
	CONSTRAINT "dish_products_dish_id_product_id_pk" PRIMARY KEY("dish_id","product_id")
);
--> statement-breakpoint
CREATE TABLE "dishes" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"course_category" "dish_course_category" NOT NULL,
	"requires_freezer" boolean DEFAULT false NOT NULL,
	"tags" jsonb,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "menu_packages" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"year" integer NOT NULL,
	"subtitle" text NOT NULL,
	"summary" text NOT NULL,
	"buffet_dish_count_label" text NOT NULL,
	"waiter_per_guests" integer DEFAULT 20 NOT NULL,
	"maitre_per_guests" integer,
	"steward_per_guests" integer DEFAULT 100 NOT NULL,
	"contract_hours" integer DEFAULT 8 NOT NULL,
	"crystal_glass_included" boolean DEFAULT false NOT NULL,
	"general_conditions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"payment_conditions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "package_category_rules" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"package_id" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"course_category" "dish_course_category" NOT NULL,
	"label" text NOT NULL,
	"selection_limit" integer DEFAULT 0 NOT NULL,
	"is_included" boolean DEFAULT true NOT NULL,
	"is_optional_extra" boolean DEFAULT false NOT NULL,
	"extra_cost_note" text,
	"notes" text
);
--> statement-breakpoint
CREATE TABLE "package_rule_dishes" (
	"tenant_id" text NOT NULL,
	"rule_id" text NOT NULL,
	"dish_id" text NOT NULL,
	"is_fixed" boolean DEFAULT false NOT NULL,
	CONSTRAINT "package_rule_dishes_rule_id_dish_id_pk" PRIMARY KEY("rule_id","dish_id")
);
--> statement-breakpoint
CREATE TABLE "clients" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"email" text,
	"notes" text,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_audit_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"event_id" text NOT NULL,
	"user_id" text,
	"timestamp" timestamp with time zone DEFAULT now() NOT NULL,
	"action" "audit_action" NOT NULL,
	"summary" text NOT NULL,
	"details" text
);
--> statement-breakpoint
CREATE TABLE "event_cold_items" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"event_id" text NOT NULL,
	"product_id" text NOT NULL,
	"name" text NOT NULL,
	"section" "cold_section" NOT NULL,
	"unit_id" text NOT NULL,
	"unit_label" text NOT NULL,
	"portion_spec" text,
	"selected_variant" text,
	"source_dish_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"quantity_status" "quantity_status" DEFAULT 'pending' NOT NULL,
	"quantity_amount" double precision,
	"quantity_reason" text,
	"separated" boolean DEFAULT false NOT NULL,
	"checked" boolean DEFAULT false NOT NULL,
	"notes" text,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_contract_snapshots" (
	"event_id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"package_id" text NOT NULL,
	"package_slug" text NOT NULL,
	"package_name" text NOT NULL,
	"snapshot_at" timestamp with time zone NOT NULL,
	"staff_rules" jsonb NOT NULL,
	"crystal_glass_included" boolean DEFAULT false NOT NULL,
	"category_rules" jsonb NOT NULL,
	"removed_dish_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_dry_items" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"event_id" text NOT NULL,
	"product_id" text NOT NULL,
	"name" text NOT NULL,
	"section" "dry_section" NOT NULL,
	"unit_id" text NOT NULL,
	"unit_label" text NOT NULL,
	"portion_spec" text,
	"selected_variant" text,
	"source_dish_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"quantity_status" "quantity_status" DEFAULT 'pending' NOT NULL,
	"quantity_amount" double precision,
	"quantity_reason" text,
	"separated" boolean DEFAULT false NOT NULL,
	"checked" boolean DEFAULT false NOT NULL,
	"notes" text,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_final_conferences" (
	"event_id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"contract_ends_at" text,
	"conference_time" text,
	"elcio_team_responsible" text,
	"cerimonial_checker_name" text,
	"breakages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"extra_hours_waiters" jsonb NOT NULL,
	"extra_hours_drinks" jsonb NOT NULL,
	"leftover_drinks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"extra_materials_return" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"photo_instruction" text NOT NULL,
	"photo_sent_confirmed" boolean DEFAULT false NOT NULL,
	"notes" text,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_hortifruti_items" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"event_id" text NOT NULL,
	"product_id" text NOT NULL,
	"name" text NOT NULL,
	"supplier" text DEFAULT 'STRAPASSON' NOT NULL,
	"unit_id" text NOT NULL,
	"unit_label" text NOT NULL,
	"source_dish_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"quantity_status" "quantity_status" DEFAULT 'pending' NOT NULL,
	"quantity_amount" double precision,
	"quantity_reason" text,
	"separated" boolean DEFAULT false NOT NULL,
	"checked" boolean DEFAULT false NOT NULL,
	"notes" text,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_meat_items" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"event_id" text NOT NULL,
	"meat_cut_id" text NOT NULL,
	"product_id" text NOT NULL,
	"name" text NOT NULL,
	"unit_id" text NOT NULL,
	"unit_label" text NOT NULL,
	"context_note" text,
	"source_dish_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"quantity_status" "quantity_status" DEFAULT 'pending' NOT NULL,
	"quantity_amount" double precision,
	"quantity_reason" text,
	"temperar" boolean DEFAULT false NOT NULL,
	"levar_grelhado" boolean DEFAULT false NOT NULL,
	"levar_reserva" boolean DEFAULT false NOT NULL,
	"notes" text,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_menu_selections" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"event_id" text NOT NULL,
	"course_category" "dish_course_category" NOT NULL,
	"original_dish_id" text,
	"selected_dish_id" text NOT NULL,
	"source_package_id" text NOT NULL,
	"is_cross_package_swap" boolean DEFAULT false NOT NULL,
	"is_extra_item" boolean DEFAULT false NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_production_items" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"event_id" text NOT NULL,
	"preparation_id" text NOT NULL,
	"name" text NOT NULL,
	"category" "preparation_category" NOT NULL,
	"context_note" text,
	"requires_pan_type" text,
	"source_dish_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"quantity_status" "quantity_status" DEFAULT 'pending' NOT NULL,
	"quantity_amount" double precision,
	"quantity_unit_id" text NOT NULL,
	"quantity_reason" text,
	"unit_label" text NOT NULL,
	"responsible" text,
	"status" "sheet_item_status" DEFAULT 'pendente' NOT NULL,
	"notes" text,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_tableware_items" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"event_id" text NOT NULL,
	"product_id" text NOT NULL,
	"name" text NOT NULL,
	"category" "tableware_category" NOT NULL,
	"unit_id" text NOT NULL,
	"unit_label" text NOT NULL,
	"selected_variant" text,
	"quantity_status" "quantity_status" DEFAULT 'pending' NOT NULL,
	"quantity_amount" double precision,
	"quantity_reason" text,
	"quantity_separated" integer,
	"checked" boolean DEFAULT false NOT NULL,
	"notes" text,
	"is_standard_item" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_variables" (
	"event_id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"public_profile_id" text NOT NULL,
	"climate_id" text NOT NULL,
	"period_id" text NOT NULL,
	"safety_margin_id" text,
	"custom_safety_margin_percent" double precision,
	"custom_variables" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_waiter_drinks" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"event_id" text NOT NULL,
	"product_id" text,
	"name" text NOT NULL,
	"included" boolean DEFAULT false NOT NULL,
	"quantity_status" "quantity_status" DEFAULT 'pending' NOT NULL,
	"quantity_amount" double precision,
	"quantity_unit_id" text NOT NULL,
	"quantity_reason" text,
	"has_operator" boolean,
	"sparkling_mode" text,
	"sparkling_toast_guests" integer,
	"notes" text,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_waiter_setups" (
	"event_id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"waiters_assigned" text DEFAULT '' NOT NULL,
	"stewards_assigned" text DEFAULT '' NOT NULL,
	"delivery_label" text,
	"table_setup" jsonb NOT NULL,
	"reception_setup" jsonb NOT NULL,
	"coffee_table_setup" jsonb NOT NULL,
	"cake_and_desserts_setup" jsonb NOT NULL,
	"bride_groom_table_setup" jsonb NOT NULL,
	"late_night_snack_setup" jsonb NOT NULL,
	"maitre_instructions" jsonb NOT NULL,
	"dance_floor_bar" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"code" text NOT NULL,
	"client_id" text NOT NULL,
	"client_name" text NOT NULL,
	"client_phone" text NOT NULL,
	"name" text NOT NULL,
	"event_date" date NOT NULL,
	"start_time" text NOT NULL,
	"end_time" text,
	"timezone" text DEFAULT 'America/Sao_Paulo' NOT NULL,
	"venue_name" text NOT NULL,
	"venue_address" text DEFAULT '' NOT NULL,
	"event_type_id" text NOT NULL,
	"notes" text,
	"adults_count" integer NOT NULL,
	"children_count" integer DEFAULT 0 NOT NULL,
	"special_guests_count" integer DEFAULT 0 NOT NULL,
	"staff_guests_count" integer DEFAULT 0 NOT NULL,
	"status" "event_status" DEFAULT 'confirmado' NOT NULL,
	"contract_package_id" text NOT NULL,
	"meat_departure_forecast" text,
	"sheets_generated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by_user_id" text,
	"updated_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "events_adults_non_neg_chk" CHECK ("events"."adults_count" >= 0),
	CONSTRAINT "events_children_non_neg_chk" CHECK ("events"."children_count" >= 0),
	CONSTRAINT "events_special_non_neg_chk" CHECK ("events"."special_guests_count" >= 0),
	CONSTRAINT "events_staff_non_neg_chk" CHECK ("events"."staff_guests_count" >= 0)
);
--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_invitations" ADD CONSTRAINT "user_invitations_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_invitations" ADD CONSTRAINT "user_invitations_invited_by_user_id_users_id_fk" FOREIGN KEY ("invited_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "climate_conditions" ADD CONSTRAINT "climate_conditions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_periods" ADD CONSTRAINT "event_periods_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_types" ADD CONSTRAINT "event_types_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meat_cuts" ADD CONSTRAINT "meat_cuts_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meat_cuts" ADD CONSTRAINT "meat_cuts_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meat_cuts" ADD CONSTRAINT "meat_cuts_default_unit_id_units_id_fk" FOREIGN KEY ("default_unit_id") REFERENCES "public"."units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparation_ingredients" ADD CONSTRAINT "preparation_ingredients_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparation_ingredients" ADD CONSTRAINT "preparation_ingredients_preparation_id_preparations_id_fk" FOREIGN KEY ("preparation_id") REFERENCES "public"."preparations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparation_ingredients" ADD CONSTRAINT "preparation_ingredients_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparation_ingredients" ADD CONSTRAINT "preparation_ingredients_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparation_meat_links" ADD CONSTRAINT "preparation_meat_links_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparation_meat_links" ADD CONSTRAINT "preparation_meat_links_preparation_id_preparations_id_fk" FOREIGN KEY ("preparation_id") REFERENCES "public"."preparations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparation_meat_links" ADD CONSTRAINT "preparation_meat_links_meat_cut_id_meat_cuts_id_fk" FOREIGN KEY ("meat_cut_id") REFERENCES "public"."meat_cuts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparation_product_links" ADD CONSTRAINT "preparation_product_links_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparation_product_links" ADD CONSTRAINT "preparation_product_links_preparation_id_preparations_id_fk" FOREIGN KEY ("preparation_id") REFERENCES "public"."preparations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparation_product_links" ADD CONSTRAINT "preparation_product_links_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparations" ADD CONSTRAINT "preparations_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparations" ADD CONSTRAINT "preparations_default_unit_id_units_id_fk" FOREIGN KEY ("default_unit_id") REFERENCES "public"."units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparations" ADD CONSTRAINT "preparations_yield_unit_id_units_id_fk" FOREIGN KEY ("yield_unit_id") REFERENCES "public"."units"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_default_unit_id_units_id_fk" FOREIGN KEY ("default_unit_id") REFERENCES "public"."units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public_profiles" ADD CONSTRAINT "public_profiles_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "safety_margins" ADD CONSTRAINT "safety_margins_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "standard_notes" ADD CONSTRAINT "standard_notes_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "units" ADD CONSTRAINT "units_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dish_meats" ADD CONSTRAINT "dish_meats_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dish_meats" ADD CONSTRAINT "dish_meats_dish_id_dishes_id_fk" FOREIGN KEY ("dish_id") REFERENCES "public"."dishes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dish_meats" ADD CONSTRAINT "dish_meats_meat_cut_id_meat_cuts_id_fk" FOREIGN KEY ("meat_cut_id") REFERENCES "public"."meat_cuts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dish_preparations" ADD CONSTRAINT "dish_preparations_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dish_preparations" ADD CONSTRAINT "dish_preparations_dish_id_dishes_id_fk" FOREIGN KEY ("dish_id") REFERENCES "public"."dishes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dish_preparations" ADD CONSTRAINT "dish_preparations_preparation_id_preparations_id_fk" FOREIGN KEY ("preparation_id") REFERENCES "public"."preparations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dish_products" ADD CONSTRAINT "dish_products_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dish_products" ADD CONSTRAINT "dish_products_dish_id_dishes_id_fk" FOREIGN KEY ("dish_id") REFERENCES "public"."dishes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dish_products" ADD CONSTRAINT "dish_products_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dishes" ADD CONSTRAINT "dishes_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "menu_packages" ADD CONSTRAINT "menu_packages_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "package_category_rules" ADD CONSTRAINT "package_category_rules_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "package_category_rules" ADD CONSTRAINT "package_category_rules_package_id_menu_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."menu_packages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "package_rule_dishes" ADD CONSTRAINT "package_rule_dishes_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "package_rule_dishes" ADD CONSTRAINT "package_rule_dishes_rule_id_package_category_rules_id_fk" FOREIGN KEY ("rule_id") REFERENCES "public"."package_category_rules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "package_rule_dishes" ADD CONSTRAINT "package_rule_dishes_dish_id_dishes_id_fk" FOREIGN KEY ("dish_id") REFERENCES "public"."dishes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clients" ADD CONSTRAINT "clients_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_audit_logs" ADD CONSTRAINT "event_audit_logs_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_audit_logs" ADD CONSTRAINT "event_audit_logs_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_audit_logs" ADD CONSTRAINT "event_audit_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_cold_items" ADD CONSTRAINT "event_cold_items_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_cold_items" ADD CONSTRAINT "event_cold_items_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_cold_items" ADD CONSTRAINT "event_cold_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_cold_items" ADD CONSTRAINT "event_cold_items_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_contract_snapshots" ADD CONSTRAINT "event_contract_snapshots_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_contract_snapshots" ADD CONSTRAINT "event_contract_snapshots_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_dry_items" ADD CONSTRAINT "event_dry_items_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_dry_items" ADD CONSTRAINT "event_dry_items_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_dry_items" ADD CONSTRAINT "event_dry_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_dry_items" ADD CONSTRAINT "event_dry_items_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_final_conferences" ADD CONSTRAINT "event_final_conferences_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_final_conferences" ADD CONSTRAINT "event_final_conferences_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_hortifruti_items" ADD CONSTRAINT "event_hortifruti_items_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_hortifruti_items" ADD CONSTRAINT "event_hortifruti_items_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_hortifruti_items" ADD CONSTRAINT "event_hortifruti_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_hortifruti_items" ADD CONSTRAINT "event_hortifruti_items_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_meat_items" ADD CONSTRAINT "event_meat_items_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_meat_items" ADD CONSTRAINT "event_meat_items_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_meat_items" ADD CONSTRAINT "event_meat_items_meat_cut_id_meat_cuts_id_fk" FOREIGN KEY ("meat_cut_id") REFERENCES "public"."meat_cuts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_meat_items" ADD CONSTRAINT "event_meat_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_meat_items" ADD CONSTRAINT "event_meat_items_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_menu_selections" ADD CONSTRAINT "event_menu_selections_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_menu_selections" ADD CONSTRAINT "event_menu_selections_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_menu_selections" ADD CONSTRAINT "event_menu_selections_original_dish_id_dishes_id_fk" FOREIGN KEY ("original_dish_id") REFERENCES "public"."dishes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_menu_selections" ADD CONSTRAINT "event_menu_selections_selected_dish_id_dishes_id_fk" FOREIGN KEY ("selected_dish_id") REFERENCES "public"."dishes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_production_items" ADD CONSTRAINT "event_production_items_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_production_items" ADD CONSTRAINT "event_production_items_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_production_items" ADD CONSTRAINT "event_production_items_preparation_id_preparations_id_fk" FOREIGN KEY ("preparation_id") REFERENCES "public"."preparations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_production_items" ADD CONSTRAINT "event_production_items_quantity_unit_id_units_id_fk" FOREIGN KEY ("quantity_unit_id") REFERENCES "public"."units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_tableware_items" ADD CONSTRAINT "event_tableware_items_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_tableware_items" ADD CONSTRAINT "event_tableware_items_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_tableware_items" ADD CONSTRAINT "event_tableware_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_tableware_items" ADD CONSTRAINT "event_tableware_items_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_variables" ADD CONSTRAINT "event_variables_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_variables" ADD CONSTRAINT "event_variables_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_variables" ADD CONSTRAINT "event_variables_public_profile_id_public_profiles_id_fk" FOREIGN KEY ("public_profile_id") REFERENCES "public"."public_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_variables" ADD CONSTRAINT "event_variables_climate_id_climate_conditions_id_fk" FOREIGN KEY ("climate_id") REFERENCES "public"."climate_conditions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_variables" ADD CONSTRAINT "event_variables_period_id_event_periods_id_fk" FOREIGN KEY ("period_id") REFERENCES "public"."event_periods"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_variables" ADD CONSTRAINT "event_variables_safety_margin_id_safety_margins_id_fk" FOREIGN KEY ("safety_margin_id") REFERENCES "public"."safety_margins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_waiter_drinks" ADD CONSTRAINT "event_waiter_drinks_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_waiter_drinks" ADD CONSTRAINT "event_waiter_drinks_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_waiter_drinks" ADD CONSTRAINT "event_waiter_drinks_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_waiter_drinks" ADD CONSTRAINT "event_waiter_drinks_quantity_unit_id_units_id_fk" FOREIGN KEY ("quantity_unit_id") REFERENCES "public"."units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_waiter_setups" ADD CONSTRAINT "event_waiter_setups_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_waiter_setups" ADD CONSTRAINT "event_waiter_setups_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_event_type_id_event_types_id_fk" FOREIGN KEY ("event_type_id") REFERENCES "public"."event_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_contract_package_id_menu_packages_id_fk" FOREIGN KEY ("contract_package_id") REFERENCES "public"."menu_packages"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "sessions_token_hash_uq" ON "sessions" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "sessions_user_id_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_expires_at_idx" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "tenants_slug_uq" ON "tenants" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "user_invitations_token_hash_uq" ON "user_invitations" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "user_invitations_tenant_email_idx" ON "user_invitations" USING btree ("tenant_id","email");--> statement-breakpoint
CREATE UNIQUE INDEX "users_tenant_email_uq" ON "users" USING btree ("tenant_id","email");--> statement-breakpoint
CREATE INDEX "users_email_idx" ON "users" USING btree ("email");--> statement-breakpoint
CREATE INDEX "users_tenant_role_idx" ON "users" USING btree ("tenant_id","role");--> statement-breakpoint
CREATE UNIQUE INDEX "climate_conditions_tenant_name_uq" ON "climate_conditions" USING btree ("tenant_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "event_periods_tenant_name_uq" ON "event_periods" USING btree ("tenant_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "event_types_tenant_name_uq" ON "event_types" USING btree ("tenant_id","name");--> statement-breakpoint
CREATE INDEX "meat_cuts_tenant_idx" ON "meat_cuts" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "prep_ingredients_prep_idx" ON "preparation_ingredients" USING btree ("preparation_id");--> statement-breakpoint
CREATE INDEX "prep_meat_links_tenant_idx" ON "preparation_meat_links" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "prep_prod_links_tenant_idx" ON "preparation_product_links" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "preparations_tenant_category_idx" ON "preparations" USING btree ("tenant_id","category");--> statement-breakpoint
CREATE INDEX "preparations_tenant_name_idx" ON "preparations" USING btree ("tenant_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "products_tenant_name_uq" ON "products" USING btree ("tenant_id","name");--> statement-breakpoint
CREATE INDEX "products_tenant_category_idx" ON "products" USING btree ("tenant_id","category");--> statement-breakpoint
CREATE INDEX "products_tenant_active_idx" ON "products" USING btree ("tenant_id","active");--> statement-breakpoint
CREATE UNIQUE INDEX "public_profiles_tenant_name_uq" ON "public_profiles" USING btree ("tenant_id","name");--> statement-breakpoint
CREATE INDEX "safety_margins_tenant_idx" ON "safety_margins" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "standard_notes_tenant_module_idx" ON "standard_notes" USING btree ("tenant_id","module");--> statement-breakpoint
CREATE UNIQUE INDEX "units_tenant_code_uq" ON "units" USING btree ("tenant_id","code");--> statement-breakpoint
CREATE INDEX "units_tenant_idx" ON "units" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "dish_meats_tenant_idx" ON "dish_meats" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "dish_preps_tenant_idx" ON "dish_preparations" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "dish_products_tenant_idx" ON "dish_products" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "dishes_tenant_category_idx" ON "dishes" USING btree ("tenant_id","course_category");--> statement-breakpoint
CREATE INDEX "dishes_tenant_name_idx" ON "dishes" USING btree ("tenant_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "menu_packages_tenant_slug_uq" ON "menu_packages" USING btree ("tenant_id","slug");--> statement-breakpoint
CREATE INDEX "menu_packages_tenant_active_idx" ON "menu_packages" USING btree ("tenant_id","active");--> statement-breakpoint
CREATE INDEX "pkg_rules_package_idx" ON "package_category_rules" USING btree ("package_id","sort_order");--> statement-breakpoint
CREATE INDEX "pkg_rules_tenant_idx" ON "package_category_rules" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "pkg_rule_dishes_tenant_idx" ON "package_rule_dishes" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "clients_tenant_name_idx" ON "clients" USING btree ("tenant_id","name");--> statement-breakpoint
CREATE INDEX "clients_tenant_phone_idx" ON "clients" USING btree ("tenant_id","phone");--> statement-breakpoint
CREATE INDEX "evt_audit_event_ts_idx" ON "event_audit_logs" USING btree ("event_id","timestamp");--> statement-breakpoint
CREATE INDEX "evt_audit_tenant_idx" ON "event_audit_logs" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "evt_cold_tenant_event_idx" ON "event_cold_items" USING btree ("tenant_id","event_id");--> statement-breakpoint
CREATE INDEX "evt_cold_product_idx" ON "event_cold_items" USING btree ("tenant_id","product_id");--> statement-breakpoint
CREATE INDEX "evt_snapshots_tenant_idx" ON "event_contract_snapshots" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "evt_dry_tenant_event_idx" ON "event_dry_items" USING btree ("tenant_id","event_id");--> statement-breakpoint
CREATE INDEX "evt_dry_product_idx" ON "event_dry_items" USING btree ("tenant_id","product_id");--> statement-breakpoint
CREATE INDEX "evt_final_conf_tenant_idx" ON "event_final_conferences" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "evt_horti_tenant_event_idx" ON "event_hortifruti_items" USING btree ("tenant_id","event_id");--> statement-breakpoint
CREATE INDEX "evt_horti_product_idx" ON "event_hortifruti_items" USING btree ("tenant_id","product_id");--> statement-breakpoint
CREATE INDEX "evt_meat_tenant_event_idx" ON "event_meat_items" USING btree ("tenant_id","event_id");--> statement-breakpoint
CREATE INDEX "evt_selections_event_idx" ON "event_menu_selections" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "evt_selections_tenant_event_idx" ON "event_menu_selections" USING btree ("tenant_id","event_id");--> statement-breakpoint
CREATE INDEX "evt_prod_tenant_event_idx" ON "event_production_items" USING btree ("tenant_id","event_id");--> statement-breakpoint
CREATE INDEX "evt_prod_event_status_idx" ON "event_production_items" USING btree ("event_id","status");--> statement-breakpoint
CREATE INDEX "evt_tableware_tenant_event_idx" ON "event_tableware_items" USING btree ("tenant_id","event_id");--> statement-breakpoint
CREATE INDEX "evt_tableware_product_idx" ON "event_tableware_items" USING btree ("tenant_id","product_id");--> statement-breakpoint
CREATE INDEX "evt_variables_tenant_idx" ON "event_variables" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "evt_waiter_drinks_tenant_event_idx" ON "event_waiter_drinks" USING btree ("tenant_id","event_id");--> statement-breakpoint
CREATE INDEX "evt_waiter_setup_tenant_idx" ON "event_waiter_setups" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "events_tenant_code_uq" ON "events" USING btree ("tenant_id","code");--> statement-breakpoint
CREATE INDEX "events_tenant_date_idx" ON "events" USING btree ("tenant_id","event_date");--> statement-breakpoint
CREATE INDEX "events_tenant_status_idx" ON "events" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE INDEX "events_tenant_client_idx" ON "events" USING btree ("tenant_id","client_id");