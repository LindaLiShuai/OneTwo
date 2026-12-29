ALTER TABLE "users" ADD COLUMN "identifier_hash" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "identifier_masked" text;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_identifier_hash_unique" UNIQUE("identifier_hash");