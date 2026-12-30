ALTER TABLE "family_members" ADD COLUMN "enabled_metrics" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "family_members" ADD COLUMN "spouse_member_id" integer;--> statement-breakpoint
ALTER TABLE "family_members" ADD CONSTRAINT "family_members_spouse_member_id_family_members_id_fk" FOREIGN KEY ("spouse_member_id") REFERENCES "public"."family_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "family_members_spouse_idx" ON "family_members" USING btree ("spouse_member_id");--> statement-breakpoint
UPDATE "family_members" SET "enabled_metrics" = '["weight","bp","glucose","heartRate","temperature","spo2","sleep","medications"]'::jsonb WHERE "module" = 'general';