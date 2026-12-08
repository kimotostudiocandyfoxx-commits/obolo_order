CREATE TABLE "dachi_group_members" (
	"group_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"admin" boolean DEFAULT false NOT NULL,
	"muted" boolean DEFAULT false NOT NULL,
	"invited_by" uuid,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone,
	"left_at" timestamp with time zone,
	CONSTRAINT "dachi_group_members_group_id_user_id_pk" PRIMARY KEY("group_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "dachi_groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "dachi_messages" ADD COLUMN "group_id" uuid;--> statement-breakpoint
ALTER TABLE "dachi_group_members" ADD CONSTRAINT "dachi_group_members_group_id_dachi_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."dachi_groups"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dachi_group_members" ADD CONSTRAINT "dachi_group_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dachi_group_members" ADD CONSTRAINT "dachi_group_members_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dachi_groups" ADD CONSTRAINT "dachi_groups_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "dachi_group_members_user_idx" ON "dachi_group_members" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "dachi_messages" ADD CONSTRAINT "dachi_messages_group_id_dachi_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."dachi_groups"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "dachi_messages_group_idx" ON "dachi_messages" USING btree ("group_id","created_at");