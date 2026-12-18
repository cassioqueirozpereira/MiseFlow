ALTER TABLE "event_waiter_drinks" ADD COLUMN "is_manual_override" boolean DEFAULT true NOT NULL;
--> statement-breakpoint
ALTER TABLE "event_waiter_drinks" ALTER COLUMN "is_manual_override" SET DEFAULT false;
