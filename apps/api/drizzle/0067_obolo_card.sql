CREATE TABLE "dachi_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"requester_id" uuid NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"answered_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "card_token" text;--> statement-breakpoint
ALTER TABLE "dachi_requests" ADD CONSTRAINT "dachi_requests_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dachi_requests" ADD CONSTRAINT "dachi_requests_requester_id_users_id_fk" FOREIGN KEY ("requester_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "dachi_requests_pair_idx" ON "dachi_requests" USING btree ("owner_id","requester_id");--> statement-breakpoint
CREATE INDEX "dachi_requests_owner_idx" ON "dachi_requests" USING btree ("owner_id","state");--> statement-breakpoint
CREATE UNIQUE INDEX "users_card_token_uq" ON "users" USING btree ("card_token");