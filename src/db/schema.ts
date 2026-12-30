import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  /** HMAC-SHA256(归一化身份证号)，必填且唯一；存量账号补填前可为空，不存明文 */
  idcardHash: text("idcard_hash").unique(),
  /** 脱敏后的身份证号，仅用于界面展示 */
  idcardMasked: text("idcard_masked"),
  /** HMAC-SHA256(归一化手机号)，可选且唯一，不存明文 */
  phoneHash: text("phone_hash").unique(),
  /** 脱敏后的手机号，仅用于界面展示 */
  phoneMasked: text("phone_masked"),
  /** HMAC-SHA256(归一化邮箱)，可选且唯一，不存明文 */
  emailHash: text("email_hash").unique(),
  /** 脱敏后的邮箱，仅用于界面展示 */
  emailMasked: text("email_masked"),
  passwordHash: text("password_hash").notNull(),
  /** 会话版本：修改或重置密码时自增，使旧登录令牌立即失效 */
  sessionVersion: integer("session_version").notNull().default(0),
  displayName: text("display_name"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const pregnancies = pgTable("pregnancies", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  nickname: text("nickname").notNull().default("宝宝"),
  lmpDate: date("lmp_date", { mode: "string" }).notNull(),
  heightCm: real("height_cm"),
  prePregnancyWeightKg: real("pre_pregnancy_weight_kg"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const dayRecords = pgTable(
  "day_records",
  {
    id: serial("id").primaryKey(),
    pregnancyId: integer("pregnancy_id")
      .notNull()
      .references(() => pregnancies.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    weightKg: real("weight_kg"),
    bpSystolic: integer("bp_systolic"),
    bpDiastolic: integer("bp_diastolic"),
    glucoseFasting: real("glucose_fasting"),
    glucosePostprandial: real("glucose_postprandial"),
    hcgMiuMl: real("hcg_miu_ml"),
    progesteroneNgMl: real("progesterone_ng_ml"),
    fetalMovementCount: integer("fetal_movement_count"),
    fetalMovementMinutes: integer("fetal_movement_minutes"),
    mood: integer("mood"),
    sleepHours: real("sleep_hours"),
    sleepQuality: integer("sleep_quality"),
    nausea: integer("nausea"),
    fatigue: integer("fatigue"),
    edema: integer("edema"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("day_records_preg_date_uq").on(t.pregnancyId, t.date)]
);

export const foods = pgTable("foods", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  category: text("category").notNull(),
  safetyFlag: text("safety_flag").notNull().default("safe"),
  safetyNote: text("safety_note"),
  nutrientTags: text("nutrient_tags")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
});

export const meals = pgTable(
  "meals",
  {
    id: serial("id").primaryKey(),
    dayRecordId: integer("day_record_id")
      .notNull()
      .references(() => dayRecords.id, { onDelete: "cascade" }),
    mealType: text("meal_type").notNull(),
  },
  (t) => [uniqueIndex("meals_day_type_uq").on(t.dayRecordId, t.mealType)]
);

export const mealItems = pgTable(
  "meal_items",
  {
    id: serial("id").primaryKey(),
    mealId: integer("meal_id")
      .notNull()
      .references(() => meals.id, { onDelete: "cascade" }),
    foodId: integer("food_id").references(() => foods.id, { onDelete: "set null" }),
    foodName: text("food_name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("meal_items_meal_idx").on(t.mealId)]
);

export const checkupSchedule = pgTable("checkup_schedule", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  weekStart: integer("week_start").notNull(),
  weekEnd: integer("week_end").notNull(),
  category: text("category").notNull().default("必查"),
  description: text("description").notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const checkupStatuses = pgTable(
  "checkup_statuses",
  {
    id: serial("id").primaryKey(),
    pregnancyId: integer("pregnancy_id")
      .notNull()
      .references(() => pregnancies.id, { onDelete: "cascade" }),
    scheduleId: integer("schedule_id")
      .notNull()
      .references(() => checkupSchedule.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("pending"),
    scheduledDate: date("scheduled_date", { mode: "string" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("checkup_statuses_preg_schedule_uq").on(t.pregnancyId, t.scheduleId)]
);

export const checkups = pgTable(
  "checkups",
  {
    id: serial("id").primaryKey(),
    pregnancyId: integer("pregnancy_id")
      .notNull()
      .references(() => pregnancies.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    title: text("title").notNull(),
    results: text("results"),
    doctorNotes: text("doctor_notes"),
    scheduleId: integer("schedule_id").references(() => checkupSchedule.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("checkups_preg_date_idx").on(t.pregnancyId, t.date)]
);

export const periodSummaries = pgTable(
  "period_summaries",
  {
    id: serial("id").primaryKey(),
    pregnancyId: integer("pregnancy_id")
      .notNull()
      .references(() => pregnancies.id, { onDelete: "cascade" }),
    periodType: text("period_type").notNull(), // 'week' | 'month'
    periodNumber: integer("period_number").notNull(),
    summaryText: text("summary_text").notNull().default(""),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("period_summaries_uq").on(t.pregnancyId, t.periodType, t.periodNumber),
  ]
);

export const familyMembers = pgTable(
  "family_members",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    relation: text("relation").notNull().default("本人"),
    /** 辈分：-2 祖辈 / -1 父辈 / 0 同辈 / 1 子辈 / 2 孙辈 */
    generation: integer("generation").notNull().default(0),
    /** 指标模块：pregnancy 孕期 / general 常规 */
    module: text("module").notNull().default("general"),
    /** 常规模块启用的记录项目 key 列表；空数组表示尚未设置 */
    enabledMetrics: jsonb("enabled_metrics").$type<string[]>().notNull().default([]),
    /** owner 主账号 / member 家庭成员 */
    role: text("role").notNull().default("member"),
    /** 性别：male / female / null 未填写 */
    gender: text("gender"),
    /** 出生日期（阳历，可选，用于计算年龄与阳历生日） */
    birthDate: date("birth_date", { mode: "string" }),
    /** 农历生日月份 1–12（闰月时仍记录对应月份） */
    lunarBirthMonth: integer("lunar_birth_month"),
    /** 农历生日日期 1–30 */
    lunarBirthDay: integer("lunar_birth_day"),
    /** 农历生日是否为闰月 */
    lunarBirthIsLeap: boolean("lunar_birth_is_leap").notNull().default(false),
    /** 头像版本时间；非空表示 member_avatars 中有头像 */
    avatarUpdatedAt: timestamp("avatar_updated_at", { withTimezone: true }),
    pregnancyId: integer("pregnancy_id").references(() => pregnancies.id, {
      onDelete: "set null",
    }),
    /** 父亲成员 id（必须是上一辈分成员） */
    fatherMemberId: integer("father_member_id").references((): AnyPgColumn => familyMembers.id, {
      onDelete: "set null",
    }),
    /** 母亲成员 id（必须是上一辈分成员） */
    motherMemberId: integer("mother_member_id").references((): AnyPgColumn => familyMembers.id, {
      onDelete: "set null",
    }),
    /** 配偶成员 id（显式配偶关系，用于非主账号成员的原生家庭外配偶） */
    spouseMemberId: integer("spouse_member_id").references((): AnyPgColumn => familyMembers.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("family_members_father_idx").on(t.fatherMemberId),
    index("family_members_mother_idx").on(t.motherMemberId),
    index("family_members_spouse_idx").on(t.spouseMemberId),
    uniqueIndex("family_members_single_owner_uq")
      .on(t.role)
      .where(sql`"role" = 'owner'`),
  ]
);

export const memberAvatars = pgTable("member_avatars", {
  memberId: integer("member_id")
    .primaryKey()
    .references(() => familyMembers.id, { onDelete: "cascade" }),
  mime: text("mime").notNull(),
  dataBase64: text("data_base64").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const moduleGrants = pgTable(
  "module_grants",
  {
    id: serial("id").primaryKey(),
    targetMemberId: integer("target_member_id")
      .notNull()
      .references(() => familyMembers.id, { onDelete: "cascade" }),
    granteeUserId: integer("grantee_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    module: text("module").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("module_grants_uq").on(t.targetMemberId, t.granteeUserId, t.module),
    index("module_grants_target_idx").on(t.targetMemberId),
  ]
);

export const memberViewGrants = pgTable(
  "member_view_grants",
  {
    id: serial("id").primaryKey(),
    targetMemberId: integer("target_member_id")
      .notNull()
      .references(() => familyMembers.id, { onDelete: "cascade" }),
    granteeUserId: integer("grantee_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("member_view_grants_uq").on(t.targetMemberId, t.granteeUserId),
    index("member_view_grants_target_idx").on(t.targetMemberId),
  ]
);

export const generalRecords = pgTable(
  "general_records",
  {
    id: serial("id").primaryKey(),
    memberId: integer("member_id")
      .notNull()
      .references(() => familyMembers.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    weightKg: real("weight_kg"),
    bpSystolic: integer("bp_systolic"),
    bpDiastolic: integer("bp_diastolic"),
    glucoseFasting: real("glucose_fasting"),
    glucosePostprandial: real("glucose_postprandial"),
    heartRate: integer("heart_rate"),
    temperatureC: real("temperature_c"),
    spo2: integer("spo2"),
    sleepHours: real("sleep_hours"),
    sleepQuality: integer("sleep_quality"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("general_records_member_date_uq").on(t.memberId, t.date)]
);

export const medications = pgTable(
  "medications",
  {
    id: serial("id").primaryKey(),
    memberId: integer("member_id")
      .notNull()
      .references(() => familyMembers.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    name: text("name").notNull(),
    dose: text("dose"),
    time: text("time"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("medications_member_date_idx").on(t.memberId, t.date)]
);

export type User = typeof users.$inferSelect;
export type Pregnancy = typeof pregnancies.$inferSelect;
export type DayRecord = typeof dayRecords.$inferSelect;
export type Food = typeof foods.$inferSelect;
export type Meal = typeof meals.$inferSelect;
export type MealItem = typeof mealItems.$inferSelect;
export type CheckupScheduleItem = typeof checkupSchedule.$inferSelect;
export type CheckupStatus = typeof checkupStatuses.$inferSelect;
export type Checkup = typeof checkups.$inferSelect;
export type PeriodSummary = typeof periodSummaries.$inferSelect;
export type FamilyMember = typeof familyMembers.$inferSelect;
export type MemberAvatar = typeof memberAvatars.$inferSelect;
export type ModuleGrant = typeof moduleGrants.$inferSelect;
export type MemberViewGrant = typeof memberViewGrants.$inferSelect;
export type GeneralRecord = typeof generalRecords.$inferSelect;
export type Medication = typeof medications.$inferSelect;
