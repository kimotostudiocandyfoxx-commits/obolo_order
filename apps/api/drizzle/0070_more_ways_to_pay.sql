CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"ref" text NOT NULL,
	"kind" text NOT NULL,
	"product" text NOT NULL,
	"amount_jpy" integer NOT NULL,
	"mana" integer DEFAULT 0 NOT NULL,
	"months" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"pay_month" text NOT NULL,
	"pass_starts_at" timestamp with time zone,
	"pass_ends_at" timestamp with time zone,
	"pass_granted" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"paid_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "order_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "pay_guardian_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payments_provider_ref_uq" ON "payments" USING btree ("provider","ref");--> statement-breakpoint
CREATE INDEX "payments_user_month_idx" ON "payments" USING btree ("user_id","pay_month");--> statement-breakpoint
CREATE INDEX "payments_pass_idx" ON "payments" USING btree ("kind","status","pass_ends_at");