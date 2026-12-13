ALTER TABLE "bluena_saves" ADD COLUMN "trip_planet" text;--> statement-breakpoint
ALTER TABLE "bluena_saves" ADD COLUMN "trip_lane" text;--> statement-breakpoint
ALTER TABLE "bluena_saves" ADD COLUMN "watched_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "bluena_saves_trip_idx" ON "bluena_saves" USING btree ("user_id","trip_planet");