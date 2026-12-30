CREATE TABLE "member_view_grants" (
	"id" serial PRIMARY KEY NOT NULL,
	"target_member_id" integer NOT NULL,
	"grantee_user_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "member_view_grants" ADD CONSTRAINT "member_view_grants_target_member_id_family_members_id_fk" FOREIGN KEY ("target_member_id") REFERENCES "public"."family_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_view_grants" ADD CONSTRAINT "member_view_grants_grantee_user_id_users_id_fk" FOREIGN KEY ("grantee_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "member_view_grants_uq" ON "member_view_grants" USING btree ("target_member_id","grantee_user_id");--> statement-breakpoint
CREATE INDEX "member_view_grants_target_idx" ON "member_view_grants" USING btree ("target_member_id");--> statement-breakpoint
INSERT INTO "member_view_grants" ("target_member_id", "grantee_user_id")
SELECT DISTINCT "target_member_id", "grantee_user_id" FROM "module_grants"
ON CONFLICT DO NOTHING;