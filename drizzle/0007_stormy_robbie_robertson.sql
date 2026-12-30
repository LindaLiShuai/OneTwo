ALTER TABLE "family_members" ADD COLUMN "lunar_birth_month" integer;--> statement-breakpoint
ALTER TABLE "family_members" ADD COLUMN "lunar_birth_day" integer;--> statement-breakpoint
ALTER TABLE "family_members" ADD COLUMN "lunar_birth_is_leap" boolean DEFAULT false NOT NULL;