CREATE TABLE "pouch_state" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"buy_confirmed_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "work_purchases" (
	"buyer_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"work_id" uuid NOT NULL,
	"maker_id" uuid NOT NULL,
	"price_jpy" integer NOT NULL,
	"maker_jpy" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "work_purchases_buyer_id_kind_work_id_pk" PRIMARY KEY("buyer_id","kind","work_id")
);
--> statement-breakpoint
ALTER TABLE "planet_work_meta" ADD COLUMN "price_jpy" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "pouch_state" ADD CONSTRAINT "pouch_state_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_purchases" ADD CONSTRAINT "work_purchases_buyer_id_users_id_fk" FOREIGN KEY ("buyer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_purchases" ADD CONSTRAINT "work_purchases_maker_id_users_id_fk" FOREIGN KEY ("maker_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "work_purchases_maker_idx" ON "work_purchases" USING btree ("maker_id","created_at");--> statement-breakpoint
CREATE INDEX "work_purchases_buyer_idx" ON "work_purchases" USING btree ("buyer_id","created_at");