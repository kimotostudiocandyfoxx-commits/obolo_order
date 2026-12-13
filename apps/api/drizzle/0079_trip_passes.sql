CREATE TABLE "trip_passes" (
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"post_id" uuid NOT NULL,
	"planet" text NOT NULL,
	"lane" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trip_passes_user_id_kind_post_id_pk" PRIMARY KEY("user_id","kind","post_id")
);
--> statement-breakpoint
ALTER TABLE "trip_passes" ADD CONSTRAINT "trip_passes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "trip_passes_user_idx" ON "trip_passes" USING btree ("user_id","created_at");