"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import * as t from "@/db/schema";
import { requirePregnancyWrite } from "@/lib/session";
import { addDays, isValidDateStr } from "@/lib/dates";
import { monthOfDate, weekOfDate } from "@/lib/gestation";
import { MEAL_TYPES } from "@/lib/constants";
import type {
  ActionResult,
  CheckupInput,
  DayMetricsInput,
  MealItemInput,
} from "@/lib/action-types";

function revalidateDatePaths(lmp: string, date: string) {
  revalidatePath(`/day/${date}`);
  const w = weekOfDate(lmp, date);
  if (w >= 0 && w <= 42) revalidatePath(`/week/${w}`);
  revalidatePath(`/month/${monthOfDate(lmp, date)}`);
  revalidatePath("/trends");
  revalidatePath("/");
}

function chk(
  v: unknown,
  label: string,
  min: number,
  max: number,
  int = false
): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`${label}格式不正确`);
  if (int && !Number.isInteger(v)) throw new Error(`${label}应为整数`);
  if (v < min || v > max) throw new Error(`${label}超出合理范围（${min}–${max}）`);
  return v;
}

async function ensureDayRecord(pregnancyId: number, date: string): Promise<number> {
  const db = getDb();
  const [existing] = await db
    .select({ id: t.dayRecords.id })
    .from(t.dayRecords)
    .where(and(eq(t.dayRecords.pregnancyId, pregnancyId), eq(t.dayRecords.date, date)))
    .limit(1);
  if (existing) return existing.id;
  const inserted = await db
    .insert(t.dayRecords)
    .values({ pregnancyId, date })
    .onConflictDoNothing()
    .returning({ id: t.dayRecords.id });
  if (inserted[0]) return inserted[0].id;
  const [again] = await db
    .select({ id: t.dayRecords.id })
    .from(t.dayRecords)
    .where(and(eq(t.dayRecords.pregnancyId, pregnancyId), eq(t.dayRecords.date, date)))
    .limit(1);
  return again.id;
}

/* ---------------------------- 日期层：指标与笔记 ---------------------------- */

export async function saveDayMetrics(date: string, input: DayMetricsInput): Promise<ActionResult> {
  const guard = await requirePregnancyWrite("day_metrics");
  if (!guard.ok) return { ok: false, error: guard.error };
  const { pregnancy } = guard;
  if (!isValidDateStr(date)) return { ok: false, error: "日期无效" };
  try {
    const data = {
      weightKg: chk(input.weightKg, "体重", 20, 250),
      bpSystolic: chk(input.bpSystolic, "收缩压", 50, 260, true),
      bpDiastolic: chk(input.bpDiastolic, "舒张压", 30, 180, true),
      glucoseFasting: chk(input.glucoseFasting, "空腹血糖", 0.5, 40),
      glucosePostprandial: chk(input.glucosePostprandial, "餐后血糖", 0.5, 40),
      hcgMiuMl: chk(input.hcgMiuMl, "HCG", 0, 1000000),
      progesteroneNgMl: chk(input.progesteroneNgMl, "孕酮", 0, 500),
      fetalMovementCount: chk(input.fetalMovementCount, "胎动次数", 0, 999, true),
      fetalMovementMinutes: chk(input.fetalMovementMinutes, "胎动记录时长", 0, 1440, true),
      mood: chk(input.mood, "心情", 1, 5, true),
      sleepHours: chk(input.sleepHours, "睡眠时长", 0, 24),
      sleepQuality: chk(input.sleepQuality, "睡眠质量", 1, 3, true),
      nausea: chk(input.nausea, "恶心/孕吐程度", 0, 3, true),
      fatigue: chk(input.fatigue, "疲劳程度", 0, 3, true),
      edema: chk(input.edema, "水肿程度", 0, 3, true),
    };
    if (data.bpSystolic != null && data.bpDiastolic != null && data.bpSystolic <= data.bpDiastolic) {
      return { ok: false, error: "收缩压应高于舒张压" };
    }
    const db = getDb();
    const [existing] = await db
      .select({ id: t.dayRecords.id })
      .from(t.dayRecords)
      .where(and(eq(t.dayRecords.pregnancyId, pregnancy.id), eq(t.dayRecords.date, date)))
      .limit(1);
    if (existing) {
      await db
        .update(t.dayRecords)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(t.dayRecords.id, existing.id));
    } else {
      await db.insert(t.dayRecords).values({ pregnancyId: pregnancy.id, date, ...data });
    }
    revalidateDatePaths(pregnancy.lmpDate, date);
    return { ok: true, message: "指标已保存" };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "保存失败" };
  }
}

export async function saveDayNote(date: string, text: string): Promise<ActionResult> {
  const guard = await requirePregnancyWrite("day_notes");
  if (!guard.ok) return { ok: false, error: guard.error };
  const { pregnancy } = guard;
  if (!isValidDateStr(date)) return { ok: false, error: "日期无效" };
  const notes = text.trim();
  if (notes.length > 2000) return { ok: false, error: "笔记过长（最多 2000 字）" };
  const db = getDb();
  const [existing] = await db
    .select({ id: t.dayRecords.id })
    .from(t.dayRecords)
    .where(and(eq(t.dayRecords.pregnancyId, pregnancy.id), eq(t.dayRecords.date, date)))
    .limit(1);
  if (existing) {
    await db
      .update(t.dayRecords)
      .set({ notes: notes || null, updatedAt: new Date() })
      .where(eq(t.dayRecords.id, existing.id));
  } else if (notes) {
    await db.insert(t.dayRecords).values({ pregnancyId: pregnancy.id, date, notes });
  }
  revalidateDatePaths(pregnancy.lmpDate, date);
  return { ok: true, message: "笔记已保存" };
}

/* ---------------------------- 日期层：每日菜单 ---------------------------- */

export async function addMealItem(
  date: string,
  mealType: string,
  input: MealItemInput
): Promise<ActionResult> {
  const guard = await requirePregnancyWrite("meals");
  if (!guard.ok) return { ok: false, error: guard.error };
  const { pregnancy } = guard;
  if (!isValidDateStr(date)) return { ok: false, error: "日期无效" };
  if (!MEAL_TYPES.some((m) => m.key === mealType)) return { ok: false, error: "餐次无效" };

  const db = getDb();
  let foodId: number | null = null;
  let foodName = "";

  if (input.foodId != null) {
    const [food] = await db.select().from(t.foods).where(eq(t.foods.id, input.foodId)).limit(1);
    if (!food) return { ok: false, error: "食材不存在" };
    foodId = food.id;
    foodName = food.name;
  } else {
    foodName = (input.foodName ?? "").trim();
    if (!foodName) return { ok: false, error: "请输入食材名称" };
    if (foodName.length > 30) return { ok: false, error: "食材名称过长" };
    const [food] = await db.select().from(t.foods).where(eq(t.foods.name, foodName)).limit(1);
    if (food) {
      foodId = food.id;
      foodName = food.name;
    }
  }

  const recordId = await ensureDayRecord(pregnancy.id, date);
  let [meal] = await db
    .select()
    .from(t.meals)
    .where(and(eq(t.meals.dayRecordId, recordId), eq(t.meals.mealType, mealType)))
    .limit(1);
  if (!meal) {
    [meal] = await db.insert(t.meals).values({ dayRecordId: recordId, mealType }).returning();
  }
  await db.insert(t.mealItems).values({ mealId: meal.id, foodId, foodName });
  revalidateDatePaths(pregnancy.lmpDate, date);
  return { ok: true };
}

export async function removeMealItem(itemId: number): Promise<ActionResult> {
  const guard = await requirePregnancyWrite("meals");
  if (!guard.ok) return { ok: false, error: guard.error };
  const { pregnancy } = guard;
  const db = getDb();
  const rows = await db
    .select({ itemId: t.mealItems.id, date: t.dayRecords.date })
    .from(t.mealItems)
    .innerJoin(t.meals, eq(t.mealItems.mealId, t.meals.id))
    .innerJoin(t.dayRecords, eq(t.meals.dayRecordId, t.dayRecords.id))
    .where(and(eq(t.mealItems.id, itemId), eq(t.dayRecords.pregnancyId, pregnancy.id)))
    .limit(1);
  if (rows.length === 0) return { ok: false, error: "记录不存在" };
  await db.delete(t.mealItems).where(eq(t.mealItems.id, itemId));
  revalidateDatePaths(pregnancy.lmpDate, rows[0].date);
  return { ok: true };
}

export async function copyYesterdayMeals(date: string): Promise<ActionResult> {
  const guard = await requirePregnancyWrite("meals");
  if (!guard.ok) return { ok: false, error: guard.error };
  const { pregnancy } = guard;
  if (!isValidDateStr(date)) return { ok: false, error: "日期无效" };
  const db = getDb();
  const yesterday = addDays(date, -1);

  const yRows = await db
    .select({
      mealType: t.meals.mealType,
      foodId: t.mealItems.foodId,
      foodName: t.mealItems.foodName,
    })
    .from(t.dayRecords)
    .innerJoin(t.meals, eq(t.meals.dayRecordId, t.dayRecords.id))
    .innerJoin(t.mealItems, eq(t.mealItems.mealId, t.meals.id))
    .where(and(eq(t.dayRecords.pregnancyId, pregnancy.id), eq(t.dayRecords.date, yesterday)));
  if (yRows.length === 0) return { ok: false, error: "昨天没有菜单记录可复制" };

  const recordId = await ensureDayRecord(pregnancy.id, date);
  const existingMeals = await db
    .select()
    .from(t.meals)
    .where(eq(t.meals.dayRecordId, recordId));
  const existingMealIds = existingMeals.map((m) => m.id);
  const existingItems = existingMealIds.length
    ? await db
        .select({ mealId: t.mealItems.mealId })
        .from(t.mealItems)
        .where(inArray(t.mealItems.mealId, existingMealIds))
    : [];
  const nonEmptyMealIds = new Set(existingItems.map((i) => i.mealId));

  const groups = new Map<string, { foodId: number | null; foodName: string }[]>();
  for (const r of yRows) {
    const list = groups.get(r.mealType) ?? [];
    list.push({ foodId: r.foodId, foodName: r.foodName });
    groups.set(r.mealType, list);
  }

  let copied = 0;
  for (const [mealType, items] of groups) {
    const meal = existingMeals.find((m) => m.mealType === mealType);
    if (meal && nonEmptyMealIds.has(meal.id)) continue; // 该餐今天已有内容，跳过
    let mealId = meal?.id;
    if (!mealId) {
      const [inserted] = await db
        .insert(t.meals)
        .values({ dayRecordId: recordId, mealType })
        .returning();
      mealId = inserted.id;
    }
    await db.insert(t.mealItems).values(items.map((i) => ({ mealId, ...i })));
    copied += items.length;
  }
  if (copied === 0) return { ok: false, error: "今天的各餐都已有记录，未复制" };
  revalidateDatePaths(pregnancy.lmpDate, date);
  return { ok: true, message: `已复制昨日 ${copied} 项食材` };
}

/* ---------------------------- 日期层：产检记录 ---------------------------- */

export async function saveCheckup(date: string, input: CheckupInput): Promise<ActionResult> {
  const guard = await requirePregnancyWrite("checkups_record");
  if (!guard.ok) return { ok: false, error: guard.error };
  const { pregnancy } = guard;
  if (!isValidDateStr(date)) return { ok: false, error: "日期无效" };
  const title = (input.title ?? "").trim();
  if (!title) return { ok: false, error: "请填写产检项目" };
  if (title.length > 60) return { ok: false, error: "产检项目名称过长" };
  const results = (input.results ?? "").trim();
  const doctorNotes = (input.doctorNotes ?? "").trim();
  if (results.length > 2000 || doctorNotes.length > 2000) {
    return { ok: false, error: "内容过长（最多 2000 字）" };
  }
  await getDb()
    .insert(t.checkups)
    .values({
      pregnancyId: pregnancy.id,
      date,
      title,
      results: results || null,
      doctorNotes: doctorNotes || null,
    });
  revalidatePath("/checkups");
  revalidateDatePaths(pregnancy.lmpDate, date);
  return { ok: true, message: "产检记录已保存" };
}

export async function deleteCheckup(id: number): Promise<ActionResult> {
  const guard = await requirePregnancyWrite("checkups_record");
  if (!guard.ok) return { ok: false, error: guard.error };
  const { pregnancy } = guard;
  const db = getDb();
  const [row] = await db
    .select({ id: t.checkups.id, date: t.checkups.date })
    .from(t.checkups)
    .where(and(eq(t.checkups.id, id), eq(t.checkups.pregnancyId, pregnancy.id)))
    .limit(1);
  if (!row) return { ok: false, error: "记录不存在" };
  await db.delete(t.checkups).where(eq(t.checkups.id, id));
  revalidatePath("/checkups");
  revalidateDatePaths(pregnancy.lmpDate, row.date);
  return { ok: true, message: "已删除" };
}
