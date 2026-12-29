CREATE TABLE "family_members" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"name" text NOT NULL,
	"relation" text DEFAULT '本人' NOT NULL,
	"generation" integer DEFAULT 0 NOT NULL,
	"module" text DEFAULT 'general' NOT NULL,
	"role" text DEFAULT 'member' NOT NULL,
	"pregnancy_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "family_members_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "general_records" (
	"id" serial PRIMARY KEY NOT NULL,
	"member_id" integer NOT NULL,
	"date" date NOT NULL,
	"weight_kg" real,
	"bp_systolic" integer,
	"bp_diastolic" integer,
	"glucose_fasting" real,
	"glucose_postprandial" real,
	"heart_rate" integer,
	"temperature_c" real,
	"spo2" integer,
	"sleep_hours" real,
	"sleep_quality" integer,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "medications" (
	"id" serial PRIMARY KEY NOT NULL,
	"member_id" integer NOT NULL,
	"date" date NOT NULL,
	"name" text NOT NULL,
	"dose" text,
	"time" text,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "module_grants" (
	"id" serial PRIMARY KEY NOT NULL,
	"target_member_id" integer NOT NULL,
	"grantee_user_id" integer NOT NULL,
	"module" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "family_members" ADD CONSTRAINT "family_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_members" ADD CONSTRAINT "family_members_pregnancy_id_pregnancies_id_fk" FOREIGN KEY ("pregnancy_id") REFERENCES "public"."pregnancies"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "general_records" ADD CONSTRAINT "general_records_member_id_family_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."family_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medications" ADD CONSTRAINT "medications_member_id_family_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."family_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_grants" ADD CONSTRAINT "module_grants_target_member_id_family_members_id_fk" FOREIGN KEY ("target_member_id") REFERENCES "public"."family_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_grants" ADD CONSTRAINT "module_grants_grantee_user_id_users_id_fk" FOREIGN KEY ("grantee_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "general_records_member_date_uq" ON "general_records" USING btree ("member_id","date");--> statement-breakpoint
CREATE INDEX "medications_member_date_idx" ON "medications" USING btree ("member_id","date");--> statement-breakpoint
CREATE UNIQUE INDEX "module_grants_uq" ON "module_grants" USING btree ("target_member_id","grantee_user_id","module");--> statement-breakpoint
CREATE INDEX "module_grants_target_idx" ON "module_grants" USING btree ("target_member_id");
