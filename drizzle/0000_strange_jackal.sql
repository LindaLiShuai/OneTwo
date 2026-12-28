CREATE TABLE "checkup_schedule" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"week_start" integer NOT NULL,
	"week_end" integer NOT NULL,
	"category" text DEFAULT '必查' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "checkup_statuses" (
	"id" serial PRIMARY KEY NOT NULL,
	"pregnancy_id" integer NOT NULL,
	"schedule_id" integer NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"scheduled_date" date,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "checkups" (
	"id" serial PRIMARY KEY NOT NULL,
	"pregnancy_id" integer NOT NULL,
	"date" date NOT NULL,
	"title" text NOT NULL,
	"results" text,
	"doctor_notes" text,
	"schedule_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "day_records" (
	"id" serial PRIMARY KEY NOT NULL,
	"pregnancy_id" integer NOT NULL,
	"date" date NOT NULL,
	"weight_kg" real,
	"bp_systolic" integer,
	"bp_diastolic" integer,
	"glucose_fasting" real,
	"glucose_postprandial" real,
	"fetal_movement_count" integer,
	"fetal_movement_minutes" integer,
	"mood" integer,
	"sleep_hours" real,
	"sleep_quality" integer,
	"nausea" integer,
	"fatigue" integer,
	"edema" integer,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "foods" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"safety_flag" text DEFAULT 'safe' NOT NULL,
	"safety_note" text,
	"nutrient_tags" text[] DEFAULT '{}'::text[] NOT NULL,
	CONSTRAINT "foods_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "meal_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"meal_id" integer NOT NULL,
	"food_id" integer,
	"food_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "meals" (
	"id" serial PRIMARY KEY NOT NULL,
	"day_record_id" integer NOT NULL,
	"meal_type" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "period_summaries" (
	"id" serial PRIMARY KEY NOT NULL,
	"pregnancy_id" integer NOT NULL,
	"period_type" text NOT NULL,
	"period_number" integer NOT NULL,
	"summary_text" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pregnancies" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"nickname" text DEFAULT '宝宝' NOT NULL,
	"lmp_date" date NOT NULL,
	"height_cm" real,
	"pre_pregnancy_weight_kg" real,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"display_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "checkup_statuses" ADD CONSTRAINT "checkup_statuses_pregnancy_id_pregnancies_id_fk" FOREIGN KEY ("pregnancy_id") REFERENCES "public"."pregnancies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkup_statuses" ADD CONSTRAINT "checkup_statuses_schedule_id_checkup_schedule_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."checkup_schedule"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkups" ADD CONSTRAINT "checkups_pregnancy_id_pregnancies_id_fk" FOREIGN KEY ("pregnancy_id") REFERENCES "public"."pregnancies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkups" ADD CONSTRAINT "checkups_schedule_id_checkup_schedule_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."checkup_schedule"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "day_records" ADD CONSTRAINT "day_records_pregnancy_id_pregnancies_id_fk" FOREIGN KEY ("pregnancy_id") REFERENCES "public"."pregnancies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meal_items" ADD CONSTRAINT "meal_items_meal_id_meals_id_fk" FOREIGN KEY ("meal_id") REFERENCES "public"."meals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meal_items" ADD CONSTRAINT "meal_items_food_id_foods_id_fk" FOREIGN KEY ("food_id") REFERENCES "public"."foods"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meals" ADD CONSTRAINT "meals_day_record_id_day_records_id_fk" FOREIGN KEY ("day_record_id") REFERENCES "public"."day_records"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "period_summaries" ADD CONSTRAINT "period_summaries_pregnancy_id_pregnancies_id_fk" FOREIGN KEY ("pregnancy_id") REFERENCES "public"."pregnancies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pregnancies" ADD CONSTRAINT "pregnancies_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "checkup_statuses_preg_schedule_uq" ON "checkup_statuses" USING btree ("pregnancy_id","schedule_id");--> statement-breakpoint
CREATE INDEX "checkups_preg_date_idx" ON "checkups" USING btree ("pregnancy_id","date");--> statement-breakpoint
CREATE UNIQUE INDEX "day_records_preg_date_uq" ON "day_records" USING btree ("pregnancy_id","date");--> statement-breakpoint
CREATE INDEX "meal_items_meal_idx" ON "meal_items" USING btree ("meal_id");--> statement-breakpoint
CREATE UNIQUE INDEX "meals_day_type_uq" ON "meals" USING btree ("day_record_id","meal_type");--> statement-breakpoint
CREATE UNIQUE INDEX "period_summaries_uq" ON "period_summaries" USING btree ("pregnancy_id","period_type","period_number");