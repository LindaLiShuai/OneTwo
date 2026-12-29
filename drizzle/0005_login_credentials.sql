ALTER TABLE "users" ADD COLUMN "idcard_hash" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "idcard_masked" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "phone_hash" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "phone_masked" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "email_hash" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "email_masked" text;--> statement-breakpoint
UPDATE "users" SET "idcard_hash" = "identifier_hash", "idcard_masked" = "identifier_masked" WHERE length("identifier_masked") = 18 AND substr("identifier_masked", 4, 11) = '***********';--> statement-breakpoint
UPDATE "users" SET "phone_hash" = "identifier_hash", "phone_masked" = "identifier_masked" WHERE length("identifier_masked") = 11 AND substr("identifier_masked", 4, 4) = '****';--> statement-breakpoint
UPDATE "users" SET "email_hash" = "identifier_hash", "email_masked" = "identifier_masked" WHERE "identifier_masked" LIKE '%@%';--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "identifier_hash";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "identifier_masked";--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_idcard_hash_unique" UNIQUE("idcard_hash");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_phone_hash_unique" UNIQUE("phone_hash");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_email_hash_unique" UNIQUE("email_hash");
