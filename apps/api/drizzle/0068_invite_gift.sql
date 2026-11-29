ALTER TABLE "invites" ADD COLUMN "gift_paid" text;--> statement-breakpoint
ALTER TABLE "invites" ADD COLUMN "gift_session_id" text;--> statement-breakpoint
ALTER TABLE "invites" ADD COLUMN "cancelled_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "invites_gift_session_uq" ON "invites" USING btree ("gift_session_id");