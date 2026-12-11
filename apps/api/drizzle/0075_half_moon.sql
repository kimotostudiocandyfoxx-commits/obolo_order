ALTER TABLE "users" ADD COLUMN "rank" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "half_step" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "half_next_at" timestamp with time zone;