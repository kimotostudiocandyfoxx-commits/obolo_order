CREATE TABLE "bati_rooms" (
	"user_id" uuid NOT NULL,
	"id" text NOT NULL,
	"kind" text NOT NULL,
	"title" text,
	"work_id" text,
	"thumb" text,
	"spell_json" jsonb,
	"summary" text,
	"status" text DEFAULT 'making' NOT NULL,
	"done_at" timestamp with time zone,
	"seen_at" timestamp with time zone,
	"told_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bati_rooms_user_id_id_pk" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "bati_talk_messages" (
	"user_id" uuid NOT NULL,
	"talk_id" text NOT NULL,
	"id" text NOT NULL,
	"talk_at" timestamp with time zone NOT NULL,
	"pos" integer NOT NULL,
	"who" text NOT NULL,
	"body" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bati_talk_messages_user_id_talk_id_id_pk" PRIMARY KEY("user_id","talk_id","id")
);
--> statement-breakpoint
ALTER TABLE "bati_rooms" ADD CONSTRAINT "bati_rooms_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bati_talk_messages" ADD CONSTRAINT "bati_talk_messages_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bati_rooms_user_updated_idx" ON "bati_rooms" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE INDEX "bati_talk_messages_user_talk_idx" ON "bati_talk_messages" USING btree ("user_id","talk_id","pos");--> statement-breakpoint
CREATE INDEX "bati_talk_messages_created_idx" ON "bati_talk_messages" USING btree ("created_at");