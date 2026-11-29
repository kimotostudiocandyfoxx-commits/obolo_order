ALTER TABLE "books" ADD COLUMN "scope" text DEFAULT 'planet' NOT NULL;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "scope" text DEFAULT 'planet' NOT NULL;--> statement-breakpoint
ALTER TABLE "goods" ADD COLUMN "scope" text DEFAULT 'planet' NOT NULL;--> statement-breakpoint
ALTER TABLE "jupiter_posts" ADD COLUMN "scope" text DEFAULT 'planet' NOT NULL;--> statement-breakpoint
ALTER TABLE "planet_posts" ADD COLUMN "scope" text DEFAULT 'planet' NOT NULL;--> statement-breakpoint
ALTER TABLE "radio_shows" ADD COLUMN "scope" text DEFAULT 'planet' NOT NULL;--> statement-breakpoint
ALTER TABLE "saturn_posts" ADD COLUMN "scope" text DEFAULT 'planet' NOT NULL;--> statement-breakpoint
UPDATE "saturn_posts" SET "scope" = 'mine' WHERE "room" = 1;
